using LSLib.LS;
using LSLib.LS.Enums;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class RenameSaveCommand
{
    public static string Execute(JsonElement args)
    {
        var saveFilePath = args.GetProperty("save_file_path").GetString();
        var outputPath = args.GetProperty("output_path").GetString();

        if (string.IsNullOrWhiteSpace(saveFilePath))
        {
            throw new ArgumentException("save_file_path is required.");
        }

        if (string.IsNullOrWhiteSpace(outputPath))
        {
            throw new ArgumentException("output_path is required.");
        }

        var input = ValidateSavePath(saveFilePath, mustExist: true);
        var output = ValidateSavePath(outputPath, mustExist: false);
        Directory.CreateDirectory(Path.GetDirectoryName(output)!);

        var oldName = Path.GetFileNameWithoutExtension(input);
        var newName = Path.GetFileNameWithoutExtension(output);
        var build = new PackageBuildData
        {
            Version = Game.BaldursGate3.PAKVersion(),
            Compression = CompressionMethod.Zlib,
            CompressionLevel = LSCompressionLevel.Default,
        };

        var reader = new PackageReader();
        using var package = reader.Read(input);
        foreach (var file in package.Files)
        {
            if (file.IsDeletion())
            {
                continue;
            }

            using var stream = file.CreateContentReader();
            using var memory = new MemoryStream();
            stream.CopyTo(memory);
            build.Files.Add(PackageBuildInputFile.CreateFromBlob(
                memory.ToArray(),
                RenameScreenshotEntry(file.Name, oldName, newName)));
        }

        using (var writer = PackageWriterFactory.Create(build, output))
        {
            writer.Write();
        }

        File.SetLastWriteTime(output, File.GetLastWriteTime(input));
        File.SetLastAccessTime(output, File.GetLastAccessTime(input));
        return output;
    }

    public static string RenameScreenshotEntry(string entryName, string oldName, string newName)
    {
        if (!entryName.EndsWith(".WebP", StringComparison.OrdinalIgnoreCase))
        {
            return entryName;
        }

        var directory = Path.GetDirectoryName(entryName)?.Replace('\\', '/');
        var extension = Path.GetExtension(entryName);
        var fileName = Path.GetFileNameWithoutExtension(entryName);
        if (!string.Equals(fileName, oldName, StringComparison.OrdinalIgnoreCase))
        {
            return entryName;
        }

        var renamed = $"{newName}{extension}";
        return string.IsNullOrEmpty(directory) ? renamed : $"{directory}/{renamed}";
    }

    public static string ValidateSavePath(string path, bool mustExist)
    {
        var trimmed = path.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
        {
            throw new ArgumentException("Save path is required.");
        }

        var extension = Path.GetExtension(trimmed);
        if (!extension.Equals(".lsv", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Save path must use the .lsv extension.");
        }

        if (Path.GetFileName(trimmed).IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
        {
            throw new ArgumentException("Save file name contains invalid characters.");
        }

        var fullPath = Path.GetFullPath(trimmed);
        if (mustExist && !File.Exists(fullPath))
        {
            throw new FileNotFoundException($"Save file not found: {fullPath}", fullPath);
        }

        if (!mustExist && Directory.Exists(fullPath))
        {
            throw new IOException($"Save output path is a directory: {fullPath}");
        }

        return fullPath;
    }
}
