using System.Text.Json;
using BG3Sidecar.Commands;
using BG3Sidecar.Models;

namespace BG3Sidecar;

public static class SidecarCommandDispatcher
{
    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public static string DispatchLine(string line)
    {
        SidecarResponse<object> response;
        try
        {
            var request = JsonSerializer.Deserialize<SidecarRequest>(line, Options)!;
            var data = Dispatch(request);
            response = new SidecarResponse<object>(true, data, null);
        }
        catch (Exception ex)
        {
            response = new SidecarResponse<object>(false, null, ex.Message);
        }

        return JsonSerializer.Serialize(response, Options);
    }

    private static object Dispatch(SidecarRequest request)
    {
        return request.Command switch
        {
            "build_project_pak"  => BuildProjectPakCommand.Execute(request.Args),
            "load_mods"          => LoadModsCommand.Execute(request.Args),
            "scan_pak_conflicts" => ScanPakConflictsCommand.Execute(request.Args),
            "validate_pak"       => ValidatePakCommand.Execute(request.Args),
            "parse_mod_settings" => ParseModSettingsCommand.Execute(request.Args),
            "write_mod_settings" => WriteModSettingsCommand.Execute(request.Args),
            "extract_pak"        => ExtractPakCommand.Execute(request.Args),
            "parse_save_order"   => ParseSaveOrderCommand.Execute(request.Args),
            "rename_save"        => RenameSaveCommand.Execute(request.Args),
            "inspect_archive"    => ArchiveCommands.Inspect(request.Args),
            "extract_archive"    => ArchiveCommands.Extract(request.Args),
            _                    => throw new NotSupportedException($"未知命令: {request.Command}")
        };
    }
}
