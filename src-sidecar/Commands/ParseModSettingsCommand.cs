using BG3Sidecar.Models;
using LSLib.LS;
using LSLib.LS.Enums;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class ParseModSettingsCommand
{
    private static readonly NodeSerializationSettings SerializationSettings = new()
    {
        ByteSwapGuids = true,
        DefaultByteSwapGuids = true
    };

    public static List<ModSettingsEntry> Execute(JsonElement args)
    {
        var filePath = args.GetProperty("file_path").GetString()!;
        if (!File.Exists(filePath)) return [];

        var loadParams = ResourceLoadParameters.FromGameVersion(Game.BaldursGate3);
        var resource = ResourceUtils.LoadResource(filePath, loadParams);
        var region = resource.Regions["ModuleSettings"];
        var mods = FindModuleShortDescNodes(region);

        return mods.Select(m => new ModSettingsEntry(
            GetGuidAttribute(m, "UUID"),
            GetAttribute(m, "Name"),
            GetAttribute(m, "Folder"),
            GetAttribute(m, "Version64"),
            GetAttribute(m, "MD5"),
            GetAttribute(m, "PublishHandle")
        ))
        .DistinctBy(entry => $"{entry.Uuid}|{entry.Name}|{entry.Folder}|{entry.Version}|{entry.Md5}|{entry.PublishHandle}")
        .ToList();
    }

    private static string GetGuidAttribute(Node node, string attributeName)
    {
        if (!node.Attributes.TryGetValue(attributeName, out var attribute))
        {
            return string.Empty;
        }

        return GuidFormats.NormalizeModSettingsGuid(attribute.Value?.ToString() ?? string.Empty);
    }

    private static string GetAttribute(Node node, string attributeName)
    {
        if (!node.Attributes.TryGetValue(attributeName, out var attribute))
        {
            return string.Empty;
        }

        return attribute.AsString(SerializationSettings) ?? attribute.Value?.ToString() ?? string.Empty;
    }

    private static IEnumerable<Node> FindModuleShortDescNodes(Region region)
    {
        if (region.Children.TryGetValue("Mods", out var directMods))
        {
            foreach (var modNode in FlattenModuleShortDescNodes(directMods))
            {
                yield return modNode;
            }
        }

        if (region.Children.TryGetValue("root", out var roots))
        {
            foreach (var root in roots)
            {
                if (root.Children.TryGetValue("Mods", out var nestedMods))
                {
                    foreach (var modNode in FlattenModuleShortDescNodes(nestedMods))
                    {
                        yield return modNode;
                    }
                }
            }
        }
    }

    private static IEnumerable<Node> FlattenModuleShortDescNodes(IEnumerable<Node> modContainers)
    {
        foreach (var container in modContainers)
        {
            if (container.Name == "ModuleShortDesc")
            {
                yield return container;
            }

            if (container.Children.TryGetValue("ModuleShortDesc", out var directEntries))
            {
                foreach (var entry in directEntries)
                {
                    yield return entry;
                }
            }

            foreach (var childList in container.Children.Values)
            {
                foreach (var child in FlattenModuleShortDescNodes(childList))
                {
                    yield return child;
                }
            }
        }
    }
}
