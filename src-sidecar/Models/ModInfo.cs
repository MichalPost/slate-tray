namespace BG3Sidecar.Models;

public record ModInfo(
    string Uuid,
    string Name,
    string Author,
    string Description,
    string Version,
    string Folder,
    string FileName,
    string ModType,
    List<string> Dependencies,
    bool IsActive = false,
    bool IsForceLoaded = false,
    bool IsEditorMod = false,
    string? WorkshopId = null,
    ulong? NexusModId = null,
    string? LastUpdated = null,
    List<string>? Tags = null,
    string? OsirisModStatus = null,
    string? Md5 = null,
    string? PublishHandle = null,
    string? FilePath = null,
    string? SourcePath = null
);

public record ModSettingsEntry(
    string Uuid,
    string Name,
    string Folder,
    string Version,
    string Md5 = "",
    string PublishHandle = ""
);

public record SaveOrderEntry(
    string Uuid,
    string Name,
    string Folder,
    string Version
);
