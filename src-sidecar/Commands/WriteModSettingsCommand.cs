using System.Text.Json;
using System.Security;

namespace BG3Sidecar.Commands;

public static class WriteModSettingsCommand
{
    private const string Template = """
        <?xml version="1.0" encoding="UTF-8"?>
        <save><version major="4" minor="8" revision="0" build="100"/>
        <region id="ModuleSettings"><node id="root"><children>
        <node id="Mods"><children>{0}</children></node>
        </children></node></region></save>
        """;

    private const string ModNode = """
        <node id="ModuleShortDesc">
          <attribute id="Folder" type="LSString" value="{0}"/>
          <attribute id="MD5" type="LSString" value="{1}"/>
          <attribute id="Name" type="LSString" value="{2}"/>
          <attribute id="PublishHandle" type="uint64" value="{3}"/>
          <attribute id="UUID" type="guid" value="{4}"/>
          <attribute id="Version64" type="int64" value="{5}"/>
        </node>
        """;

    public static bool Execute(JsonElement args)
    {
        var filePath = args.GetProperty("file_path").GetString()!;
        var profilesPath = args.TryGetProperty("profiles_path", out var profilesElement)
            ? profilesElement.GetString()
            : null;
        ValidateTargetPath(filePath, profilesPath);

        var mods = args.GetProperty("mods").EnumerateArray().Select(ParseModEntry).ToList();
        var nodes = string.Join("\n", mods.Select(m =>
            string.Format(ModNode,
                Escape(m.Folder),
                Escape(m.Md5),
                Escape(m.Name),
                Escape(m.PublishHandle),
                Escape(GuidFormats.ToModSettingsGuid(m.Uuid)),
                Escape(m.Version)
            )));

        var directory = Path.GetDirectoryName(filePath);
        if (!string.IsNullOrWhiteSpace(directory))
        {
            Directory.CreateDirectory(directory);
        }

        if (File.Exists(filePath))
        {
            File.Copy(filePath, $"{filePath}.bak", overwrite: true);
        }

        var tempPath = $"{filePath}.tmp";
        File.WriteAllText(tempPath, string.Format(Template, nodes));
        File.Move(tempPath, filePath, overwrite: true);
        return true;
    }

    private sealed record ModSettingsWriteEntry(
        string Uuid,
        string Name,
        string Folder,
        string Version,
        string Md5,
        string PublishHandle
    );

    private static ModSettingsWriteEntry ParseModEntry(JsonElement element)
    {
        var uuid = GetRequiredString(element, "uuid", "UUID");
        if (!Guid.TryParse(uuid, out _))
        {
            throw new InvalidOperationException($"UUID 无效：{uuid}");
        }

        var name = GetRequiredString(element, "name", "Name");
        var folder = GetRequiredString(element, "folder", "Folder");
        var version = GetRequiredString(element, "version", "Version64");
        if (!long.TryParse(version, out _))
        {
            throw new InvalidOperationException($"Version64 必须是 int64：{version}");
        }

        var md5 = GetOptionalString(element, "md5");
        var publishHandle = GetOptionalString(element, "publishHandle");
        if (!string.IsNullOrWhiteSpace(publishHandle) && !ulong.TryParse(publishHandle, out _))
        {
            throw new InvalidOperationException($"PublishHandle 必须是 uint64：{publishHandle}");
        }

        return new ModSettingsWriteEntry(uuid, name, folder, version, md5, publishHandle);
    }

    private static string GetRequiredString(JsonElement element, string propertyName, string displayName)
    {
        if (!element.TryGetProperty(propertyName, out var value))
        {
            throw new InvalidOperationException($"{displayName} 缺失");
        }

        var text = value.GetString()?.Trim() ?? string.Empty;
        if (string.IsNullOrWhiteSpace(text))
        {
            throw new InvalidOperationException($"{displayName} 不能为空");
        }

        return text;
    }

    private static string Escape(string? value)
    {
        return SecurityElement.Escape(value ?? string.Empty) ?? string.Empty;
    }

    private static string GetOptionalString(JsonElement element, string name)
    {
        return element.TryGetProperty(name, out var value) ? value.GetString() ?? string.Empty : string.Empty;
    }

    private static void ValidateTargetPath(string filePath, string? profilesPath)
    {
        if (!string.Equals(Path.GetFileName(filePath), "modsettings.lsx", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("只能写入 profile 下的 modsettings.lsx");
        }

        if (string.IsNullOrWhiteSpace(profilesPath))
        {
            throw new InvalidOperationException("缺少 Profiles 目录，无法安全写入 modsettings.lsx");
        }

        var root = Path.GetFullPath(profilesPath);
        var targetDirectory = Path.GetDirectoryName(Path.GetFullPath(filePath));
        if (string.IsNullOrWhiteSpace(targetDirectory))
        {
            throw new InvalidOperationException("modsettings.lsx 缺少父目录");
        }

        var relative = Path.GetRelativePath(root, targetDirectory);
        if (relative.StartsWith("..", StringComparison.Ordinal) ||
            Path.IsPathRooted(relative) ||
            string.Equals(relative, ".", StringComparison.Ordinal))
        {
            throw new InvalidOperationException("modsettings.lsx 必须位于 Profiles 目录中的某个 profile 文件夹内");
        }
    }
}
