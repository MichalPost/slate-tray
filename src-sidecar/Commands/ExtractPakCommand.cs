using LSLib.LS;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class ExtractPakCommand
{
    public static bool Execute(JsonElement args)
    {
        var pakPath = args.GetProperty("pak_path").GetString();
        var outputDir = args.GetProperty("output_dir").GetString();
        var overwrite = args.TryGetProperty("overwrite", out var overwriteValue) && overwriteValue.GetBoolean();

        if (string.IsNullOrWhiteSpace(pakPath))
        {
            throw new ArgumentException("pak_path is required.");
        }

        if (string.IsNullOrWhiteSpace(outputDir))
        {
            throw new ArgumentException("output_dir is required.");
        }

        if (!File.Exists(pakPath))
        {
            throw new FileNotFoundException($"PAK file not found: {pakPath}", pakPath);
        }

        var outputRoot = Path.GetFullPath(outputDir);
        Directory.CreateDirectory(outputRoot);

        var reader = new PackageReader();
        using var package = reader.Read(pakPath);

        foreach (var file in package.Files)
        {
            if (file.IsDeletion())
            {
                continue;
            }

            var destinationPath = GetSafeDestinationPath(outputRoot, file.Name);
            Directory.CreateDirectory(Path.GetDirectoryName(destinationPath)!);
            if (!overwrite && File.Exists(destinationPath))
            {
                throw new IOException($"Output file already exists: {destinationPath}");
            }

            using var input = file.CreateContentReader();
            using var output = File.Open(
                destinationPath,
                overwrite ? FileMode.Create : FileMode.CreateNew,
                FileAccess.Write,
                FileShare.None);
            input.CopyTo(output);
        }

        return true;
    }

    private static string GetSafeDestinationPath(string outputRoot, string entryName)
    {
        if (string.IsNullOrWhiteSpace(entryName))
        {
            throw new InvalidDataException("PAK contains an entry with an empty path.");
        }

        var normalizedEntry = entryName.Replace('/', Path.DirectorySeparatorChar)
            .Replace('\\', Path.DirectorySeparatorChar);

        if (Path.IsPathRooted(normalizedEntry))
        {
            throw new InvalidDataException($"PAK entry uses an absolute path: {entryName}");
        }

        var destinationPath = Path.GetFullPath(Path.Combine(outputRoot, normalizedEntry));
        var rootWithSeparator = outputRoot.EndsWith(Path.DirectorySeparatorChar)
            ? outputRoot
            : outputRoot + Path.DirectorySeparatorChar;

        if (!destinationPath.StartsWith(rootWithSeparator, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidDataException($"PAK entry escapes the output directory: {entryName}");
        }

        return destinationPath;
    }
}
