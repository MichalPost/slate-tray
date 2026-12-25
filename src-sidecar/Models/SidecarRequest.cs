using System.Text.Json;
using System.Text.Json.Serialization;

namespace BG3Sidecar.Models;

public record SidecarRequest(
    [property: JsonPropertyName("command")] string Command,
    [property: JsonPropertyName("args")] JsonElement Args
);

public record SidecarResponse<T>(
    [property: JsonPropertyName("success")] bool Success,
    [property: JsonPropertyName("data")] T? Data,
    [property: JsonPropertyName("error")] string? Error
);
