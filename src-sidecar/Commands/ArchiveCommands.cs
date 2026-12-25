using System.Text;
using System.Text.Json;
using SharpCompress.Archives;
using SharpCompress.Readers;

namespace BG3Sidecar.Commands;

public sealed record ArchiveJsonPayload(string EntryName, string Content);

public sealed record ArchiveInspectResult(
    List<string> Entries,
    List<ArchiveJsonPayload> JsonFiles
);

public sealed record ExtractedPakFile(string EntryName, string FileName, string ExtractedPath);

public sealed record ArchiveExtractResult(
    List<ExtractedPakFile> ExtractedPaks,
    List<ArchiveJsonPayload> JsonFiles
);

public static class ArchiveCommands
{
    private const long MaxInlineJsonBytes = 2 * 1024 * 1024; // 2 MB

    public static ArchiveInspectResult Inspect(JsonElement args)
    {
        var archivePath = args.TryGetProperty("archive_path", out var pVal) ? pVal.GetString() : null;
        if (string.IsNullOrWhiteSpace(archivePath))
        {
            throw new ArgumentException("archive_path is required.");
        }
        if (!File.Exists(archivePath))
        {
            throw new FileNotFoundException("压缩包文件不存在", archivePath);
        }

        var entries = new List<string>();
        var jsonFiles = new List<ArchiveJsonPayload>();

        if (IsTarGz(archivePath))
        {
            using var fileStream = File.OpenRead(archivePath);
            using var reader = ReaderFactory.Open(fileStream);
            while (reader.MoveToNextEntry())
            {
                if (reader.Entry.IsDirectory) continue;
                var key = NormalizeEntryKey(reader.Entry.Key);
                if (string.IsNullOrEmpty(key)) continue;
                entries.Add(key);
                if (key.EndsWith(".json", StringComparison.OrdinalIgnoreCase) &&
                    (reader.Entry.Size <= 0 || reader.Entry.Size <= MaxInlineJsonBytes))
                {
                    using var entryStream = reader.OpenEntryStream();
                    jsonFiles.Add(new ArchiveJsonPayload(key, ReadUtf8Bounded(entryStream)));
                }
            }
            return new ArchiveInspectResult(entries, jsonFiles);
        }

        using var archive = ArchiveFactory.Open(archivePath);
        foreach (var entry in archive.Entries)
        {
            if (entry.IsDirectory) continue;
            var key = NormalizeEntryKey(entry.Key);
            if (string.IsNullOrEmpty(key)) continue;
            entries.Add(key);
            if (key.EndsWith(".json", StringComparison.OrdinalIgnoreCase) &&
                (entry.Size <= 0 || entry.Size <= MaxInlineJsonBytes))
            {
                using var entryStream = entry.OpenEntryStream();
                jsonFiles.Add(new ArchiveJsonPayload(key, ReadUtf8Bounded(entryStream)));
            }
        }

        return new ArchiveInspectResult(entries, jsonFiles);
    }

    public static ArchiveExtractResult Extract(JsonElement args)
    {
        var archivePath = args.TryGetProperty("archive_path", out var pVal) ? pVal.GetString() : null;
        var outputDir = args.TryGetProperty("output_dir", out var oVal) ? oVal.GetString() : null;

        if (string.IsNullOrWhiteSpace(archivePath))
        {
            throw new ArgumentException("archive_path is required.");
        }
        if (string.IsNullOrWhiteSpace(outputDir))
        {
            throw new ArgumentException("output_dir is required.");
        }
        if (!File.Exists(archivePath))
        {
            throw new FileNotFoundException("压缩包文件不存在", archivePath);
        }

        Directory.CreateDirectory(outputDir);
        var fullOutputRoot = Path.GetFullPath(outputDir);
        var extractedPaks = new List<ExtractedPakFile>();
        var jsonFiles = new List<ArchiveJsonPayload>();
        var index = 0;

        if (IsTarGz(archivePath))
        {
            using var fileStream = File.OpenRead(archivePath);
            using var reader = ReaderFactory.Open(fileStream);
            while (reader.MoveToNextEntry())
            {
                if (reader.Entry.IsDirectory) continue;
                var key = NormalizeEntryKey(reader.Entry.Key);
                if (string.IsNullOrEmpty(key)) continue;

                if (key.EndsWith(".pak", StringComparison.OrdinalIgnoreCase))
                {
                    var baseName = SanitizePakBaseName(Path.GetFileName(key));
                    var destPath = Path.GetFullPath(Path.Combine(fullOutputRoot, $"sc-{index:D4}-{baseName}"));
                    EnsureWithinDirectory(fullOutputRoot, destPath);
                    using var entryStream = reader.OpenEntryStream();
                    using var outStream = File.Create(destPath);
                    entryStream.CopyTo(outStream);
                    extractedPaks.Add(new ExtractedPakFile(key, baseName, destPath));
                    index++;
                }
                else if (key.EndsWith(".json", StringComparison.OrdinalIgnoreCase) &&
                         (reader.Entry.Size <= 0 || reader.Entry.Size <= MaxInlineJsonBytes))
                {
                    using var entryStream = reader.OpenEntryStream();
                    jsonFiles.Add(new ArchiveJsonPayload(key, ReadUtf8Bounded(entryStream)));
                }
            }
            return new ArchiveExtractResult(extractedPaks, jsonFiles);
        }

        using var archive = ArchiveFactory.Open(archivePath);
        foreach (var entry in archive.Entries)
        {
            if (entry.IsDirectory) continue;
            var key = NormalizeEntryKey(entry.Key);
            if (string.IsNullOrEmpty(key)) continue;

            if (key.EndsWith(".pak", StringComparison.OrdinalIgnoreCase))
            {
                var baseName = SanitizePakBaseName(Path.GetFileName(key));
                var destPath = Path.GetFullPath(Path.Combine(fullOutputRoot, $"sc-{index:D4}-{baseName}"));
                EnsureWithinDirectory(fullOutputRoot, destPath);
                using var entryStream = entry.OpenEntryStream();
                using var outStream = File.Create(destPath);
                entryStream.CopyTo(outStream);
                extractedPaks.Add(new ExtractedPakFile(key, baseName, destPath));
                index++;
            }
            else if (key.EndsWith(".json", StringComparison.OrdinalIgnoreCase) &&
                     (entry.Size <= 0 || entry.Size <= MaxInlineJsonBytes))
            {
                using var entryStream = entry.OpenEntryStream();
                jsonFiles.Add(new ArchiveJsonPayload(key, ReadUtf8Bounded(entryStream)));
            }
        }

        return new ArchiveExtractResult(extractedPaks, jsonFiles);
    }

    private static bool IsTarGz(string path)
    {
        var lower = path.ToLowerInvariant();
        return lower.EndsWith(".tar.gz", StringComparison.Ordinal) ||
               lower.EndsWith(".tgz", StringComparison.Ordinal);
    }

    private static string NormalizeEntryKey(string? rawKey)
    {
        return string.IsNullOrWhiteSpace(rawKey)
            ? string.Empty
            : rawKey.Replace('\\', '/').TrimStart('/');
    }

    private static string SanitizePakBaseName(string fileName)
    {
        var trimmed = fileName.Trim();
        if (string.IsNullOrEmpty(trimmed) ||
            trimmed.Contains("..", StringComparison.Ordinal) ||
            trimmed.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
        {
            throw new InvalidOperationException($"压缩包内包含非法的 .pak 文件名: {fileName}");
        }
        return trimmed;
    }

    private static void EnsureWithinDirectory(string rootFull, string candidateFull)
    {
        var normalizedRoot = rootFull.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
                             + Path.DirectorySeparatorChar;
        if (!candidateFull.StartsWith(normalizedRoot, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("检测到跨目录压缩包路径注入，已拒绝解包");
        }
    }

    private static string ReadUtf8Bounded(Stream stream)
    {
        using var ms = new MemoryStream();
        var buffer = new byte[16 * 1024];
        long total = 0;
        int read;
        while ((read = stream.Read(buffer, 0, buffer.Length)) > 0)
        {
            total += read;
            if (total > MaxInlineJsonBytes)
            {
                throw new InvalidOperationException("压缩包内 JSON 文件超出 2MB 安全上限");
            }
            ms.Write(buffer, 0, read);
        }

        var bytes = ms.ToArray();
        // Strip UTF-8 BOM if present
        if (bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF)
        {
            return Encoding.UTF8.GetString(bytes, 3, bytes.Length - 3);
        }
        return Encoding.UTF8.GetString(bytes);
    }
}
