using BG3Sidecar.Models;
using LSLib.LS;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class ParseSaveOrderCommand
{
    private static readonly NodeSerializationSettings SerializationSettings = new()
    {
        ByteSwapGuids = true,
        DefaultByteSwapGuids = true
    };

    public static List<SaveOrderEntry> Execute(JsonElement args)
    {
        var saveFilePath = args.GetProperty("save_file_path").GetString();

        if (string.IsNullOrWhiteSpace(saveFilePath))
        {
            throw new ArgumentException("save_file_path is required.");
        }

        if (!File.Exists(saveFilePath))
        {
            throw new FileNotFoundException($"Save file not found: {saveFilePath}", saveFilePath);
        }

        var reader = new PackageReader();
        using var package = reader.Read(saveFilePath);
        var metaFile = package.Files.FirstOrDefault(p =>
            p.Name.Equals("meta.lsf", StringComparison.OrdinalIgnoreCase));

        if (metaFile == null)
        {
            throw new InvalidDataException("Save file does not contain meta.lsf; cannot parse mod load order.");
        }

        Resource resource;
        using (var stream = metaFile.CreateContentReader())
        using (var lsfReader = new LSFReader(stream))
        {
            resource = lsfReader.Read();
        }

        var modsNode = FindNode(resource, "Mods");
        if (modsNode == null)
        {
            throw new InvalidDataException("Save meta.lsf does not contain a Mods node; cannot parse mod load order.");
        }

        var modNodes = GetModNodes(modsNode).ToList();
        if (modNodes.Count == 0)
        {
            throw new InvalidDataException("Save Mods node does not contain ModuleShortDesc entries.");
        }

        var result = new List<SaveOrderEntry>();
        foreach (var node in modNodes)
        {
            var uuid = GetAttribute(node, "UUID");
            if (string.IsNullOrWhiteSpace(uuid))
            {
                continue;
            }

            result.Add(new SaveOrderEntry(
                uuid,
                GetAttribute(node, "Name"),
                GetAttribute(node, "Folder"),
                GetAttribute(node, "Version64", GetAttribute(node, "Version"))
            ));
        }

        if (result.Count == 0)
        {
            throw new InvalidDataException("Save load order did not contain any mods with UUID attributes.");
        }

        return result;
    }

    private static Node? FindNode(Resource resource, string name)
    {
        foreach (var region in resource.Regions.Values)
        {
            var match = FindNode(region, name);
            if (match != null)
            {
                return match;
            }
        }

        return null;
    }

    private static Node? FindNode(Node node, string name)
    {
        if (string.Equals(node.Name, name, StringComparison.OrdinalIgnoreCase))
        {
            return node;
        }

        foreach (var child in node.Children.Values.SelectMany(children => children))
        {
            var match = FindNode(child, name);
            if (match != null)
            {
                return match;
            }
        }

        return null;
    }

    private static IEnumerable<Node> GetModNodes(Node modsNode)
    {
        if (modsNode.Children.TryGetValue("ModuleShortDesc", out var directMods))
        {
            return directMods;
        }

        return modsNode.Children.Values
            .SelectMany(children => children)
            .SelectMany(child => child.Children.TryGetValue("ModuleShortDesc", out var nestedMods)
                ? nestedMods
                : []);
    }

    private static string GetAttribute(Node node, string attributeName, string fallback = "")
    {
        return node.Attributes.TryGetValue(attributeName, out var attribute)
            ? attribute.AsString(SerializationSettings) ?? fallback
            : fallback;
    }
}
