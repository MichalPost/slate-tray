using LSLib.LS;
using LSLib.LS.Enums;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class BuildProjectPakCommand
{
    private static readonly string[] IgnoredPackageFiles =
    [
        "ReConHistory.txt",
        "dialoglog.txt",
        "errors.txt",
        "log.txt",
        "personallog.txt",
        "story_orphanqueries_found.txt",
        "goals.div",
        "goals.raw",
        "story.div",
        "story_ac.dat",
        "story_definitions.div",
        "story.div.osi",
        ".ailog",
        ".log",
        ".debugInfo",
        ".dmp",
    ];

    public static string Execute(JsonElement args)
    {
        var gameDataPath = args.GetProperty("game_data_path").GetString();
        var modFolder = args.GetProperty("mod_folder").GetString();
        var outputPath = args.GetProperty("output_path").GetString();

        if (string.IsNullOrWhiteSpace(gameDataPath))
        {
            throw new ArgumentException("game_data_path is required.");
        }

        if (string.IsNullOrWhiteSpace(modFolder))
        {
            throw new ArgumentException("mod_folder is required.");
        }

        if (string.IsNullOrWhiteSpace(outputPath))
        {
            throw new ArgumentException("output_path is required.");
        }

        var rootPath = Path.GetFullPath(gameDataPath);
        var modsFolder = Path.Combine(rootPath, "Mods", modFolder);
        var publicFolder = Path.Combine(rootPath, "Public", modFolder);
        var inputPaths = new List<string>();
        if (Directory.Exists(modsFolder)) inputPaths.Add(modsFolder);
        if (Directory.Exists(publicFolder)) inputPaths.Add(publicFolder);

        if (inputPaths.Count == 0)
        {
            throw new DirectoryNotFoundException($"未找到项目模组目录：{modFolder}");
        }

        Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);

        var build = new PackageBuildData
        {
            Version = ResourceConversionParameters.FromGameVersion(Game.BaldursGate3).PAKVersion,
            Compression = CompressionMethod.LZ4,
            CompressionLevel = LSCompressionLevel.Default,
            Priority = 0,
        };

        foreach (var inputPath in inputPaths)
        {
            AddDirectoryFiles(rootPath, inputPath, build);
        }

        using var writer = PackageWriterFactory.Create(build, outputPath);
        writer.Write();
        return outputPath;
    }

    private static void AddDirectoryFiles(string rootPath, string inputPath, PackageBuildData build)
    {
        foreach (var filePath in Directory.EnumerateFiles(inputPath, "*", SearchOption.AllDirectories))
        {
            if (ShouldIgnoreFile(filePath)) continue;
            var relativePath = Path.GetRelativePath(rootPath, filePath);
            var packagePath = relativePath.Replace(Path.DirectorySeparatorChar, '/');
            build.Files.Add(PackageBuildInputFile.CreateFromFilesystem(filePath, packagePath));
        }
    }

    private static bool ShouldIgnoreFile(string filePath)
    {
        foreach (var ignored in IgnoredPackageFiles)
        {
            if (Path.GetFileName(filePath).Equals(ignored, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            if (ignored.StartsWith('.') && Path.GetExtension(filePath).Equals(ignored, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        return false;
    }
}
