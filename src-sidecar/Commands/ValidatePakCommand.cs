using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class ValidatePakCommand
{
    public static bool Execute(JsonElement args)
    {
        var pakPath = args.TryGetProperty("pak_path", out var pakPathValue)
            ? pakPathValue.GetString()
            : null;

        if (string.IsNullOrWhiteSpace(pakPath))
        {
            throw new ArgumentException("pak_path is required.");
        }

        if (!File.Exists(pakPath))
        {
            throw new FileNotFoundException("PAK 文件不存在", pakPath);
        }

        if (!string.Equals(Path.GetExtension(pakPath), ".pak", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("只支持 .pak 模组文件");
        }

        if (!LoadModsCommand.ValidatePak(pakPath))
        {
            throw new InvalidOperationException("PAK 中缺少有效的 meta.lsx 或可识别的 override 内容");
        }

        return true;
    }
}
