namespace BG3Sidecar;

public static class GuidFormats
{
    public static string NormalizeModSettingsGuid(string value)
    {
        var guid = value.Trim();
        if (!Guid.TryParse(guid, out _))
        {
            return guid;
        }

        var parts = guid.Split('-');
        if (parts.Length != 5 || parts[3].Length != 4 || parts[4].Length != 12)
        {
            return guid;
        }

        return string.Join(
            '-',
            parts[0],
            parts[1],
            parts[2],
            SwapWordBytes(parts[3]),
            string.Concat(ChunkBy(parts[4], 4).Select(SwapWordBytes))
        ).ToLowerInvariant();
    }

    public static string ToModSettingsGuid(string value)
    {
        return NormalizeModSettingsGuid(value);
    }

    private static IEnumerable<string> ChunkBy(string value, int chunkSize)
    {
        for (var index = 0; index < value.Length; index += chunkSize)
        {
            yield return value.Substring(index, chunkSize);
        }
    }

    private static string SwapWordBytes(string hexWord)
    {
        return hexWord.Length == 4
            ? string.Concat(hexWord.AsSpan(2, 2), hexWord.AsSpan(0, 2))
            : hexWord;
    }
}
