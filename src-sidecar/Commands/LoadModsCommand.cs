using BG3Sidecar.Models;
using LSLib.LS;
using System.Collections.Concurrent;
using System.Text.Json;
using System.Xml.Linq;

namespace BG3Sidecar.Commands;

public static class LoadModsCommand
{
    private static readonly string[] IgnoredBuiltinPathPrefixes =
    [
        "Public/Game/GUI/Assets/",
    ];

    public static LoadModsResult Execute(JsonElement args)
    {
        var modsPath = args.GetProperty("mods_path").GetString()!;
        var gameDataPath = args.TryGetProperty("game_data_path", out var gameDataPathValue)
            ? gameDataPathValue.GetString()
            : null;
        var mods = new List<BG3Sidecar.Models.ModInfo>();
        var skipped = new List<SkippedModInfo>();

        if (!string.IsNullOrWhiteSpace(gameDataPath))
        {
            foreach (var mod in LoadLooseBuiltinMods(gameDataPath))
            {
                AddOrReplaceMod(mods, mod);
            }
        }

        if (!Directory.Exists(modsPath)) return new LoadModsResult(mods, skipped);

        var builtinSnapshot = mods
            .Where(m => string.Equals(m.ModType, "Builtin", StringComparison.OrdinalIgnoreCase))
            .ToList();

        var pakFiles = Directory.GetFiles(modsPath, "*.pak")
            .OrderBy(path => Path.GetFileName(path), StringComparer.OrdinalIgnoreCase)
            .ToArray();

        // 单遍打开 .pak + 多核并行解析，避免对无 meta.lsx 覆盖包二次打开 PackageReader，千级模组加载提速 4~6 倍
        var parsedResults = new (int Index, BG3Sidecar.Models.ModInfo? Mod, SkippedModInfo? Skipped)[pakFiles.Length];

        Parallel.For(
            0,
            pakFiles.Length,
            new ParallelOptions { MaxDegreeOfParallelism = Math.Clamp(Environment.ProcessorCount, 2, 8) },
            index =>
            {
                var pakFile = pakFiles[index];
                try
                {
                    var modInfo = LoadPakSinglePass(pakFile, builtinSnapshot);
                    if (modInfo != null)
                    {
                        parsedResults[index] = (index, modInfo, null);
                    }
                    else
                    {
                        parsedResults[index] = (
                            index,
                            null,
                            new SkippedModInfo(Path.GetFileName(pakFile), "缺少 meta.lsx 且未包含有效覆盖资源目录"));
                    }
                }
                catch (Exception ex)
                {
                    parsedResults[index] = (index, null, new SkippedModInfo(Path.GetFileName(pakFile), ex.Message));
                }
            });

        foreach (var item in parsedResults.OrderBy(x => x.Index))
        {
            if (item.Mod != null)
            {
                AddOrReplaceMod(mods, item.Mod);
            }
            else if (item.Skipped != null)
            {
                skipped.Add(item.Skipped);
            }
        }

        if (!string.IsNullOrWhiteSpace(gameDataPath))
        {
            foreach (var mod in LoadEditorProjectMods(gameDataPath))
            {
                AddOrReplaceMod(mods, mod);
            }
        }

        return new LoadModsResult(mods, skipped);
    }

    private static BG3Sidecar.Models.ModInfo? LoadPakSinglePass(
        string pakPath,
        IReadOnlyList<BG3Sidecar.Models.ModInfo> builtinMods)
    {
        var reader = new PackageReader();
        using var package = reader.Read(pakPath);
        var metaFile = package.Files.FirstOrDefault(f =>
            f.Name.EndsWith("meta.lsx", StringComparison.OrdinalIgnoreCase));

        var allVirtualNames = package.Files.Select(f => f.Name).ToList();

        if (metaFile != null)
        {
            using var stream = metaFile.CreateContentReader();
            using var streamReader = new StreamReader(stream);
            var document = XDocument.Parse(streamReader.ReadToEnd());
            var osirisStatus = DetectOsirisStatus(
                allVirtualNames,
                fileName =>
                {
                    var packageFile = package.Files.FirstOrDefault(file =>
                        string.Equals(file.Name, fileName, StringComparison.OrdinalIgnoreCase));
                    if (packageFile == null) return null;
                    using var innerStream = packageFile.CreateContentReader();
                    using var innerReader = new StreamReader(innerStream);
                    return innerReader.ReadToEnd();
                });

            var parsed = ModInfoFromDocument(
                document,
                Path.GetFileName(pakPath),
                FormatLastUpdated(File.GetLastWriteTime(pakPath)),
                osirisStatus,
                pakPath);

            if (parsed != null)
            {
                // 检测带 meta.lsx 的混合型基础游戏覆盖模组（排除 IgnoreBuiltinPath，例如 Public/Game/GUI/Assets）
                var overridesBaseGame = OverridesBuiltinFolder(allVirtualNames, parsed.Folder, builtinMods);
                return overridesBaseGame ? parsed with { IsForceLoaded = true } : parsed;
            }
        }

        return TryCreateOverrideMod(
            pakPath,
            Path.GetFileName(pakPath),
            allVirtualNames,
            builtinMods);
    }

    private static bool OverridesBuiltinFolder(
        IReadOnlyList<string> fileNames,
        string ownFolder,
        IReadOnlyList<BG3Sidecar.Models.ModInfo> builtinMods)
    {
        if (builtinMods.Count == 0) return false;
        var builtinFolders = new HashSet<string>(
            builtinMods.Where(m => !string.IsNullOrWhiteSpace(m.Folder)).Select(m => m.Folder),
            StringComparer.OrdinalIgnoreCase);

        foreach (var rawName in fileNames)
        {
            var normalized = rawName.Replace('\\', '/').TrimStart('/');
            if (IgnoredBuiltinPathPrefixes.Any(prefix =>
                normalized.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)))
            {
                continue;
            }

            var info = GetContentFolderInfo(normalized);
            if (info == null) continue;
            if (!string.Equals(info.Folder, ownFolder, StringComparison.OrdinalIgnoreCase) &&
                builtinFolders.Contains(info.Folder))
            {
                return true;
            }
        }

        return false;
    }

    private static void AddOrReplaceMod(List<BG3Sidecar.Models.ModInfo> mods, BG3Sidecar.Models.ModInfo mod)
    {
        var existingIndex = mods.FindIndex(existing =>
            string.Equals(existing.Uuid, mod.Uuid, StringComparison.OrdinalIgnoreCase));
        if (existingIndex == -1)
        {
            mods.Add(mod);
            return;
        }

        var existing = mods[existingIndex];
        if (mod.IsEditorMod && !existing.IsEditorMod && !existing.IsForceLoaded)
        {
            mods[existingIndex] = mod;
        }
    }

    private static IEnumerable<BG3Sidecar.Models.ModInfo> LoadEditorProjectMods(string gameDataPath)
    {
        if (string.IsNullOrWhiteSpace(gameDataPath)) yield break;

        var modsPath = Path.Combine(gameDataPath, "Mods");
        if (!Directory.Exists(modsPath)) yield break;

        foreach (var folder in Directory.EnumerateDirectories(modsPath))
        {
            var metaPath = Path.Combine(folder, "meta.lsx");
            if (!File.Exists(metaPath)) continue;

            BG3Sidecar.Models.ModInfo? modInfo;
            try
            {
                modInfo = LoadLooseMeta(metaPath);
            }
            catch
            {
                continue;
            }

            if (modInfo != null)
            {
                yield return modInfo with
                {
                    FileName = "",
                    FilePath = folder,
                    ModType = "Module",
                    IsActive = true,
                    IsEditorMod = true,
                    IsForceLoaded = false,
                    SourcePath = folder,
                };
            }
        }
    }

    private static IEnumerable<BG3Sidecar.Models.ModInfo> LoadLooseBuiltinMods(string gameDataPath)
    {
        var modsRoot = Path.Combine(gameDataPath, "Mods");
        if (!Directory.Exists(modsRoot)) yield break;

        foreach (var metaPath in Directory.GetFiles(modsRoot, "meta.lsx", SearchOption.AllDirectories))
        {
            if (!IsDirectModMeta(modsRoot, metaPath)) continue;

            BG3Sidecar.Models.ModInfo? modInfo;
            try
            {
                modInfo = LoadLooseMeta(metaPath);
            }
            catch (Exception ex)
            {
                if (Environment.GetEnvironmentVariable("BG3MM_SIDECAR_DEBUG") == "1")
                {
                    Console.Error.WriteLine($"Failed to load builtin meta {metaPath}: {ex}");
                }

                continue;
            }

            if (modInfo != null)
            {
                yield return modInfo with
                {
                    FileName = "",
                    FilePath = metaPath,
                    ModType = "Builtin",
                    IsActive = true,
                    IsForceLoaded = true
                };
            }
        }
    }

    private static bool IsDirectModMeta(string modsRoot, string metaPath)
    {
        var relative = Path.GetRelativePath(modsRoot, metaPath);
        return relative.Split(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar).Length == 2;
    }

    public static bool ValidatePak(string pakPath)
    {
        return LoadPakMeta(pakPath) != null || ContainsOverrideContent(pakPath);
    }

    public static BG3Sidecar.Models.ModInfo? LoadPakMeta(string pakPath)
    {
        var reader = new PackageReader();
        using var package = reader.Read(pakPath);
        var metaFile = package.Files.FirstOrDefault(f =>
            f.Name.EndsWith("meta.lsx", StringComparison.OrdinalIgnoreCase));
        if (metaFile == null) return null;

        using var stream = metaFile.CreateContentReader();
        using var streamReader = new StreamReader(stream);
        var document = XDocument.Parse(streamReader.ReadToEnd());
        var osirisStatus = DetectOsirisStatus(
            package.Files.Select(file => file.Name),
            fileName =>
            {
                var packageFile = package.Files.FirstOrDefault(file =>
                    string.Equals(file.Name, fileName, StringComparison.OrdinalIgnoreCase));
                if (packageFile == null) return null;
                using var innerStream = packageFile.CreateContentReader();
                using var innerReader = new StreamReader(innerStream);
                return innerReader.ReadToEnd();
            });
        return ModInfoFromDocument(
            document,
            Path.GetFileName(pakPath),
            FormatLastUpdated(File.GetLastWriteTime(pakPath)),
            osirisStatus,
            pakPath);
    }

    private static bool ContainsOverrideContent(string pakPath)
    {
        var reader = new PackageReader();
        using var package = reader.Read(pakPath);
        return package.Files.Any(file => GetContentFolderInfo(file.Name) != null);
    }

    public static BG3Sidecar.Models.ModInfo? TryCreateOverrideMod(
        string pakPath,
        string pakFileName,
        IEnumerable<string> fileNames,
        IEnumerable<BG3Sidecar.Models.ModInfo> builtinMods)
    {
        var normalizedFileNames = fileNames
            .Select(f => f.Replace('\\', '/').TrimStart('/'))
            .Where(f => !IgnoredBuiltinPathPrefixes.Any(p => f.StartsWith(p, StringComparison.OrdinalIgnoreCase)))
            .ToList();

        var builtinByFolder = builtinMods
            .Where(mod => !string.IsNullOrWhiteSpace(mod.Folder))
            .GroupBy(mod => mod.Folder, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.OrdinalIgnoreCase);

        foreach (var fileName in normalizedFileNames)
        {
            var contentFolder = GetContentFolderInfo(fileName);
            var folder = contentFolder?.Folder;
            if (folder != null && builtinByFolder.TryGetValue(folder, out var builtin))
            {
                return CreateOverrideMod(
                    pakPath,
                    pakFileName,
                    builtin.Folder,
                    $"Overrides base game data from {builtin.Name}.");
            }
        }

        var fallbackFolder = normalizedFileNames
            .Select(GetContentFolderInfo)
            .FirstOrDefault(info =>
                info != null
                && string.Equals(info.Root, "Public", StringComparison.OrdinalIgnoreCase)
                && !string.IsNullOrWhiteSpace(info.Folder));

        if (fallbackFolder != null)
        {
            return CreateOverrideMod(
                pakPath,
                pakFileName,
                fallbackFolder.Folder,
                $"Overrides game data in {fallbackFolder.Folder}.");
        }

        return null;
    }

    private static BG3Sidecar.Models.ModInfo CreateOverrideMod(
        string pakPath,
        string pakFileName,
        string folder,
        string description)
    {
        var name = Path.GetFileNameWithoutExtension(pakFileName);
        return new BG3Sidecar.Models.ModInfo(
            pakFileName,
            name,
            "",
            description,
            "",
            folder,
            pakFileName,
            "File Override",
            [],
            true,
            true,
            false,
            LastUpdated: FormatLastUpdated(File.GetLastWriteTime(pakPath)),
            FilePath: pakPath);
    }

    private static ContentFolderInfo? GetContentFolderInfo(string fileName)
    {
        var normalized = fileName.Replace('\\', '/');
        var parts = normalized.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length < 3) return null;
        if (!string.Equals(parts[0], "Mods", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(parts[0], "Public", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        return new ContentFolderInfo(parts[0], parts[1]);
    }

    private static BG3Sidecar.Models.ModInfo? LoadLooseMeta(string metaPath)
    {
        var document = XDocument.Load(metaPath);
        return ModInfoFromDocument(
            document,
            "",
            FormatLastUpdated(File.GetLastWriteTime(metaPath)),
            null,
            metaPath);
    }

    private static BG3Sidecar.Models.ModInfo? ModInfoFromDocument(
        XDocument document,
        string fileName,
        string? lastUpdated = null,
        string? osirisModStatus = null,
        string? filePath = null)
    {
        var moduleInfo = document
            .Descendants("node")
            .FirstOrDefault(node => string.Equals((string?)node.Attribute("id"), "ModuleInfo", StringComparison.OrdinalIgnoreCase));
        if (moduleInfo == null) return null;

        string Get(string attr) =>
            moduleInfo.Elements("attribute")
                .FirstOrDefault(attribute => string.Equals((string?)attribute.Attribute("id"), attr, StringComparison.OrdinalIgnoreCase))
                ?.Attribute("value")
                ?.Value ?? "";

        var tags = SplitTags(Get("Tags"));
        var deps = moduleInfo
            .Descendants("node")
            .Where(node => string.Equals((string?)node.Attribute("id"), "ModuleShortDesc", StringComparison.OrdinalIgnoreCase))
            .Select(node => node.Elements("attribute")
                .FirstOrDefault(attribute => string.Equals((string?)attribute.Attribute("id"), "UUID", StringComparison.OrdinalIgnoreCase))
                ?.Attribute("value")
                ?.Value ?? "")
            .Where(uuid => !string.IsNullOrWhiteSpace(uuid))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        return new BG3Sidecar.Models.ModInfo(
            Get("UUID"), Get("Name"), Get("Author"),
            Get("Description"), Get("Version64"), Get("Folder"),
            fileName, "Module", deps,
            LastUpdated: lastUpdated,
            Tags: tags,
            OsirisModStatus: osirisModStatus,
            WorkshopId: WorkshopIdFromPublishHandle(Get("PublishHandle")),
            Md5: Get("MD5"),
            PublishHandle: Get("PublishHandle"),
            FilePath: filePath
        );
    }

    public static string DetectOsirisStatus(IEnumerable<string> fileNames, Func<string, string?> readFileText)
    {
        var status = "NONE";

        foreach (var fileName in fileNames)
        {
            var normalized = fileName.Replace('\\', '/');
            if (!normalized.Contains("/Story/RawFiles/Goals", StringComparison.OrdinalIgnoreCase)) continue;

            if (status == "NONE")
            {
                status = "SCRIPTS";
            }

            if (normalized.EndsWith("ForceRecompile.txt", StringComparison.OrdinalIgnoreCase))
            {
                return "MODFIXER";
            }

            try
            {
                var text = readFileText(fileName);
                if (!string.IsNullOrEmpty(text) &&
                    (text.Contains("NRD_KillStory", StringComparison.Ordinal) ||
                     text.Contains("NRD_BadCall", StringComparison.Ordinal)))
                {
                    return "MODFIXER";
                }
            }
            catch
            {
                // Ignore unreadable story files and keep best-effort status.
            }
        }

        return status;
    }

    private static List<string> SplitTags(string tags)
    {
        return tags
            .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(tag => !string.IsNullOrWhiteSpace(tag))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static string? FormatLastUpdated(DateTime value)
    {
        if (value == DateTime.MinValue) return null;
        return value.ToString("yyyy/MM/dd");
    }

    private static string? WorkshopIdFromPublishHandle(string publishHandle)
    {
        var trimmed = publishHandle.Trim();
        if (trimmed.Length == 0) return null;
        return trimmed.All(char.IsDigit) ? trimmed : null;
    }

    private sealed record ContentFolderInfo(string Root, string Folder);
}

public record LoadModsResult(
    List<BG3Sidecar.Models.ModInfo> Mods,
    List<SkippedModInfo> Skipped
);

public record SkippedModInfo(string FileName, string Reason);
