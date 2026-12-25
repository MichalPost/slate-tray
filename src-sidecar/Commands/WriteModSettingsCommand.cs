using System.Security;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class WriteModSettingsCommand
{
    // BG3 Patch 8 / Patch 7 标准无 ModOrder 模板（直接按 <node id="Mods"> 顺序解析）
    private const string Patch7And8Template = """
        <?xml version="1.0" encoding="UTF-8"?>
        <save><version major="4" minor="8" revision="0" build="100"/>
        <region id="ModuleSettings"><node id="root"><children>
        <node id="Mods"><children>{0}</children></node>
        </children></node></region></save>
        """;

    // BG3 Patch 6 旧版兼容模板（保留 ModOrder + Mods 双节点）
    private const string Patch6LegacyTemplate = """
        <?xml version="1.0" encoding="UTF-8"?>
        <save><version major="4" minor="7" revision="1" build="3"/>
        <region id="ModuleSettings"><node id="root"><children>
        <node id="ModOrder"><children>{0}</children></node>
        <node id="Mods"><children>{1}</children></node>
        </children></node></region></save>
        """;

    private const string ModOrderNode = """
        <node id="Module">
          <attribute id="UUID" type="guid" value="{0}"/>
        </node>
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

    // Patch 8 GustavX / Patch 7 GustavDev / Gustav 官方战役 UUID 集合
    private static readonly HashSet<string> BaseCampaignUuids = new(StringComparer.OrdinalIgnoreCase)
    {
        "cb555efe-2d9e-131f-8195-a89329d218ea", // GustavX (Patch 8+)
        "28ac9ce2-2aba-8cda-b3b5-6e922f71b6b8", // GustavDev (Patch 7 & Classic)
        "991c9c7a-fb80-40cb-8f0d-b92d4e80e9b1", // Gustav
    };

    private static readonly ModSettingsWriteEntry DefaultGustavXEntry = new(
        "cb555efe-2d9e-131f-8195-a89329d218ea",
        "GustavX",
        "GustavX",
        "145241946983074840",
        "ef3fcba3f3684b3088ad1f9874d4957c",
        "0"
    );

    private static readonly ModSettingsWriteEntry DefaultGustavDevEntry = new(
        "28ac9ce2-2aba-8cda-b3b5-6e922f71b6b8",
        "GustavDev",
        "GustavDev",
        "145241946983074840",
        "",
        "0"
    );

    public static bool Execute(JsonElement args)
    {
        var filePath = args.GetProperty("file_path").GetString()!;
        var profilesPath = args.TryGetProperty("profiles_path", out var profilesElement)
            ? profilesElement.GetString()
            : null;
        ValidateTargetPath(filePath, profilesPath);

        var schemaMode = args.TryGetProperty("schema_mode", out var schemaElem)
            ? (schemaElem.GetString() ?? "patch7_8")
            : "patch7_8";
        var ensureCampaign = !args.TryGetProperty("ensure_base_campaign", out var ensureElem)
            || ensureElem.ValueKind != JsonValueKind.False;
        var gameDataPath = args.TryGetProperty("game_data_path", out var dataElem)
            ? dataElem.GetString()
            : null;

        var mods = args.GetProperty("mods").EnumerateArray().Select(ParseModEntry).ToList();

        // 致命阻碍修复：确保基础战役节点（Patch 8 GustavX / Patch 7 GustavDev）始终位于 <node id="Mods"> 首位，
        // 避免博德之门3启动后无法进入主菜单或自动重置 modsettings.lsx。
        if (ensureCampaign && !mods.Any(m => BaseCampaignUuids.Contains(m.Uuid)))
        {
            var fallbackCampaign = HasGustavXPak(gameDataPath)
                ? DefaultGustavXEntry
                : DefaultGustavDevEntry;
            mods.Insert(0, fallbackCampaign);
        }

        var nodes = string.Join("\n", mods.Select(m =>
            string.Format(ModNode,
                Escape(m.Folder),
                Escape(m.Md5),
                Escape(m.Name),
                Escape(string.IsNullOrWhiteSpace(m.PublishHandle) ? "0" : m.PublishHandle),
                Escape(GuidFormats.ToModSettingsGuid(m.Uuid)),
                Escape(m.Version)
            )));

        string xmlContent;
        if (string.Equals(schemaMode, "patch6", StringComparison.OrdinalIgnoreCase))
        {
            var orderNodes = string.Join("\n", mods
                .Where(m => !BaseCampaignUuids.Contains(m.Uuid))
                .Select(m => string.Format(ModOrderNode, Escape(GuidFormats.ToModSettingsGuid(m.Uuid)))));
            xmlContent = string.Format(Patch6LegacyTemplate, orderNodes, nodes);
        }
        else
        {
            xmlContent = string.Format(Patch7And8Template, nodes);
        }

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
        File.WriteAllText(tempPath, xmlContent);
        File.Move(tempPath, filePath, overwrite: true);
        return true;
    }

    private static bool HasGustavXPak(string? gameDataPath)
    {
        if (string.IsNullOrWhiteSpace(gameDataPath) || !Directory.Exists(gameDataPath))
        {
            // 默认优先 Patch 8 GustavX，如果检测到仅存在 Gustav.pak 且无 GustavX 则回退 GustavDev
            return true;
        }

        var gustavXPak = Path.Combine(gameDataPath, "GustavX.pak");
        var gustavXDir = Path.Combine(gameDataPath, "Mods", "GustavX");
        if (File.Exists(gustavXPak) || Directory.Exists(gustavXDir))
        {
            return true;
        }

        var gustavPak = Path.Combine(gameDataPath, "Gustav.pak");
        return !File.Exists(gustavPak);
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

        var root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(profilesPath))
                   + Path.DirectorySeparatorChar;
        var targetFull = Path.GetFullPath(filePath);
        var targetDirectory = Path.GetDirectoryName(targetFull);
        if (string.IsNullOrWhiteSpace(targetDirectory))
        {
            throw new InvalidOperationException("modsettings.lsx 缺少父目录");
        }

        var normalizedDir = Path.TrimEndingDirectorySeparator(targetDirectory);
        if (!normalizedDir.StartsWith(root, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(normalizedDir + Path.DirectorySeparatorChar, root, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("modsettings.lsx 必须位于 Profiles 目录中的某个 profile 文件夹内");
        }
    }
}
