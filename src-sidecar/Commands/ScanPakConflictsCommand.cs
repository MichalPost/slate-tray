using LSLib.LS;
using System.Collections.Concurrent;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public sealed record PakFileConflictEntry(
    string VirtualPath,
    List<string> PakFileNames,
    string WinnerPakFileName
);

public sealed record ScanPakConflictsResult(
    int ScannedPakCount,
    int ConflictFileCount,
    List<PakFileConflictEntry> Conflicts
);

public static class ScanPakConflictsCommand
{
    private static readonly string[] IgnoredPrefixes =
    [
        "Public/Game/GUI/Assets/",
        "Mods/"
    ];

    public static ScanPakConflictsResult Execute(JsonElement args)
    {
        var modsPath = args.GetProperty("mods_path").GetString() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(modsPath) || !Directory.Exists(modsPath))
        {
            return new ScanPakConflictsResult(0, 0, []);
        }

        var orderedPakNames = new List<string>();
        if (args.TryGetProperty("active_pak_files", out var activeArray) &&
            activeArray.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in activeArray.EnumerateArray())
            {
                var name = item.GetString()?.Trim();
                if (!string.IsNullOrWhiteSpace(name))
                {
                    orderedPakNames.Add(name);
                }
            }
        }

        var targetPaks = orderedPakNames.Count > 0
            ? orderedPakNames
                .Select(name => Path.Combine(modsPath, Path.GetFileName(name)))
                .Where(File.Exists)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList()
            : Directory.GetFiles(modsPath, "*.pak").ToList();

        var pakOrderIndex = targetPaks
            .Select((fullPath, idx) => (Name: Path.GetFileName(fullPath), Index: idx))
            .ToDictionary(x => x.Name, x => x.Index, StringComparer.OrdinalIgnoreCase);

        var fileMap = new ConcurrentDictionary<string, ConcurrentBag<string>>(StringComparer.OrdinalIgnoreCase);

        Parallel.ForEach(
            targetPaks,
            new ParallelOptions { MaxDegreeOfParallelism = Math.Clamp(Environment.ProcessorCount, 2, 8) },
            pakPath =>
            {
                var pakName = Path.GetFileName(pakPath);
                try
                {
                    var reader = new PackageReader();
                    using var package = reader.Read(pakPath);
                    foreach (var file in package.Files)
                    {
                        var normalized = file.Name.Replace('\\', '/').TrimStart('/');
                        if (ShouldIgnoreVirtualPath(normalized)) continue;

                        var bag = fileMap.GetOrAdd(normalized, _ => []);
                        bag.Add(pakName);
                    }
                }
                catch
                {
                    // 损坏或无法读取的 pak 由 LoadMods skipped 诊断单独上报
                }
            });

        var conflicts = fileMap
            .Select(kvp =>
            {
                var distinctPaks = kvp.Value
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .OrderBy(p => pakOrderIndex.GetValueOrDefault(p, int.MaxValue))
                    .ToList();
                return (VirtualPath: kvp.Key, Paks: distinctPaks);
            })
            .Where(entry => entry.Paks.Count > 1)
            .OrderByDescending(entry => entry.Paks.Count)
            .ThenBy(entry => entry.VirtualPath, StringComparer.OrdinalIgnoreCase)
            .Take(500)
            .Select(entry => new PakFileConflictEntry(
                entry.VirtualPath,
                entry.Paks,
                entry.Paks[^1])) // BG3 后加载的模组覆盖先加载模组的同名虚拟文件
            .ToList();

        return new ScanPakConflictsResult(targetPaks.Count, conflicts.Count, conflicts);
    }

    private static bool ShouldIgnoreVirtualPath(string path)
    {
        if (string.IsNullOrWhiteSpace(path)) return true;
        if (path.EndsWith("/meta.lsx", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(path, "meta.lsx", StringComparison.OrdinalIgnoreCase) ||
            path.EndsWith("/info.json", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(path, "info.json", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        if (path.StartsWith(IgnoredPrefixes[0], StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        // Mods/<ModFolder>/meta.lsx 或 Localization 元文件不构成真实覆盖冲突
        if (path.StartsWith(IgnoredPrefixes[1], StringComparison.OrdinalIgnoreCase) &&
            path.EndsWith("meta.lsx", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        return false;
    }
}
