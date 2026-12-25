# BG3ModManager Tauri2 重构实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将现有 C# WPF 应用重构为 Tauri 2.0 + React + Vite + Tailwind CSS，保留 C# Sidecar 处理 LSLib 文件解析，前端全中文界面。

**Architecture:** Tauri 2.0 作为应用壳，Rust 后端处理系统交互（文件系统、注册表、进程管理、HTTP），C# Sidecar（`bg3mm-sidecar.exe`）专门处理 LSLib 相关的 `.pak`/`.lsx`/`.lsb` 文件解析，React 前端负责全部 UI 渲染。前后端通过 Tauri commands 和 events 通信，Sidecar 通过 stdin/stdout JSON 协议与 Rust 通信。

**Tech Stack:** Tauri 2.0, Rust, React 18, Vite 8, Tailwind CSS 4, TypeScript, Zustand (状态管理), @dnd-kit (拖拽排序), Lucide React (图标), .NET 8 (Sidecar)

---

## 项目结构总览

```
BG3ModManager/
├── src-tauri/                  # Rust/Tauri 后端
│   ├── src/
│   │   ├── main.rs
│   │   ├── lib.rs
│   │   ├── commands/           # Tauri commands
│   │   │   ├── mod_commands.rs
│   │   │   ├── profile_commands.rs
│   │   │   ├── settings_commands.rs
│   │   │   ├── update_commands.rs
│   │   │   └── sidecar_commands.rs
│   │   ├── models/             # Rust 数据模型
│   │   │   ├── mod_data.rs
│   │   │   ├── profile.rs
│   │   │   ├── load_order.rs
│   │   │   └── settings.rs
│   │   └── services/           # 业务逻辑服务
│   │       ├── registry.rs
│   │       ├── file_watcher.rs
│   │       ├── steam.rs
│   │       ├── nexus.rs
│   │       └── github.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/                        # React 前端
│   ├── components/
│   │   ├── layout/
│   │   ├── mod-list/
│   │   ├── settings/
│   │   └── common/
│   ├── stores/                 # Zustand stores
│   ├── hooks/
│   ├── types/
│   └── App.tsx
├── src-sidecar/                # C# Sidecar 项目
│   ├── Program.cs
│   ├── Commands/
│   │   ├── LoadModsCommand.cs
│   │   ├── ParseModSettingsCommand.cs
│   │   └── WriteModSettingsCommand.cs
│   └── BG3Sidecar.csproj
└── package.json
```

---

## Sidecar JSON 协议规范

Sidecar 通过 stdin 接收 JSON 命令，通过 stdout 返回 JSON 结果：

```json
// 请求格式
{ "command": "load_mods", "args": { "game_data_path": "...", "mods_path": "..." } }
{ "command": "parse_mod_settings", "args": { "file_path": "..." } }
{ "command": "write_mod_settings", "args": { "file_path": "...", "mods": [...] } }
{ "command": "get_mod_info", "args": { "pak_path": "..." } }

// 响应格式
{ "success": true, "data": { ... } }
{ "success": false, "error": "错误信息" }
```

---

## Task 1: 初始化 Tauri 2.0 + React + Vite 项目

**Files:**

- Create: `src-tauri/tauri.conf.json`
- Create: `src-tauri/Cargo.toml`
- Create: `package.json`
- Create: `vite.config.ts`
- Create: `tailwind.config.ts`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `index.html`

**Step 1: 初始化前端项目**

```bash
npm create vite@latest . -- --template react-ts
npm install
npm install -D tailwindcss @tailwindcss/vite
npm install @tauri-apps/api@^2 @tauri-apps/plugin-store @tauri-apps/plugin-shell
npm install zustand @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities
npm install lucide-react clsx tailwind-merge
```

**Step 2: 配置 vite.config.ts**

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    target: 'chrome105',
    minify: !process.env.TAURI_DEBUG ? 'esbuild' : false,
    sourcemap: !!process.env.TAURI_DEBUG,
  },
})
```

**Step 3: 初始化 Tauri**

```bash
cargo install tauri-cli --version "^2"
cargo tauri init
```

**Step 4: 配置 tauri.conf.json（关键部分）**

```json
{
  "productName": "BG3模组管理器",
  "version": "2.0.0",
  "identifier": "com.bg3modmanager.app",
  "build": {
    "beforeDevCommand": "npm run dev",
    "devUrl": "http://localhost:1420",
    "beforeBuildCommand": "npm run build",
    "frontendDist": "../dist"
  },
  "app": {
    "windows": [
      {
        "title": "BG3模组管理器",
        "width": 1280,
        "height": 800,
        "minWidth": 900,
        "minHeight": 600
      }
    ],
    "security": { "csp": null }
  },
  "bundle": {
    "externalBin": ["binaries/bg3mm-sidecar"]
  }
}
```

**Step 5: 配置 Cargo.toml**

```toml
[package]
name = "bg3-mod-manager"
version = "2.0.0"
edition = "2021"

[dependencies]
tauri = { version = "2", features = ["shell-sidecar"] }
tauri-plugin-store = "2"
tauri-plugin-shell = "2"
tauri-plugin-dialog = "2"
tauri-plugin-fs = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }
reqwest = { version = "0.12", features = ["json"] }
winreg = "0.52"
notify = "6"
anyhow = "1"
```

**Step 6: 提交**

```bash
git add -A
git commit -m "feat: 初始化 Tauri2 + React + Vite + Tailwind 项目骨架"
```

---

## Task 2: C# Sidecar 项目搭建

**Files:**

- Create: `src-sidecar/BG3Sidecar.csproj`
- Create: `src-sidecar/Program.cs`
- Create: `src-sidecar/Models/ModInfo.cs`
- Create: `src-sidecar/Models/SidecarRequest.cs`
- Create: `src-sidecar/Commands/LoadModsCommand.cs`
- Create: `src-sidecar/Commands/ParseModSettingsCommand.cs`
- Create: `src-sidecar/Commands/WriteModSettingsCommand.cs`

**Step 1: 创建 BG3Sidecar.csproj**

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0-windows</TargetFramework>
    <RuntimeIdentifier>win-x64</RuntimeIdentifier>
    <SelfContained>true</SelfContained>
    <PublishSingleFile>true</PublishSingleFile>
    <AssemblyName>bg3mm-sidecar</AssemblyName>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\External\lslib\LSLib\LSLib.csproj" />
  </ItemGroup>
</Project>
```

**Step 2: 创建 SidecarRequest 模型**

```csharp
// src-sidecar/Models/SidecarRequest.cs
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
```

**Step 3: 创建 ModInfo 模型**

```csharp
// src-sidecar/Models/ModInfo.cs
namespace BG3Sidecar.Models;

public record ModInfo(
    string Uuid, string Name, string Author,
    string Description, string Version, string Folder,
    string FileName, string ModType, List<string> Dependencies
);

public record ModSettingsEntry(string Uuid, string Name, string Folder, string Version);
```

**Step 4: 创建 LoadModsCommand**

```csharp
// src-sidecar/Commands/LoadModsCommand.cs
using BG3Sidecar.Models;
using LSLib.LS;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class LoadModsCommand
{
    public static List<ModInfo> Execute(JsonElement args)
    {
        var modsPath = args.GetProperty("mods_path").GetString()!;
        var result = new List<ModInfo>();
        if (!Directory.Exists(modsPath)) return result;

        foreach (var pakFile in Directory.GetFiles(modsPath, "*.pak"))
        {
            try
            {
                var modInfo = LoadPakMeta(pakFile);
                if (modInfo != null) result.Add(modInfo);
            }
            catch { /* 跳过无法解析的pak */ }
        }
        return result;
    }

    private static ModInfo? LoadPakMeta(string pakPath)
    {
        var reader = new PackageReader();
        var package = reader.Read(pakPath);
        var metaFile = package.Files.FirstOrDefault(f =>
            f.Name.EndsWith("meta.lsx", StringComparison.OrdinalIgnoreCase));
        if (metaFile == null) return null;

        using var stream = metaFile.MakeStream();
        var resource = ResourceUtils.LoadResource(stream, ResourceFormat.LSX);
        var root = resource.Regions["Config"].Children["root"][0];
        var moduleInfo = root.Children["ModuleInfo"][0];

        string Get(string attr) =>
            moduleInfo.Attributes.TryGetValue(attr, out var v) ? v.Value?.ToString() ?? "" : "";

        var deps = new List<string>();
        if (moduleInfo.Children.TryGetValue("Dependencies", out var depNodes))
            foreach (var dep in depNodes.SelectMany(d => d.Children.GetValueOrDefault("ModuleShortDesc") ?? []))
                if (dep.Attributes.TryGetValue("UUID", out var uid))
                    deps.Add(uid.Value?.ToString() ?? "");

        return new ModInfo(
            Get("UUID"), Get("Name"), Get("Author"),
            Get("Description"), Get("Version64"), Get("Folder"),
            Path.GetFileName(pakPath), "Adventure", deps
        );
    }
}
```

**Step 5: 创建 ParseModSettingsCommand**

```csharp
// src-sidecar/Commands/ParseModSettingsCommand.cs
using BG3Sidecar.Models;
using LSLib.LS;
using System.Text.Json;

namespace BG3Sidecar.Commands;

public static class ParseModSettingsCommand
{
    public static List<ModSettingsEntry> Execute(JsonElement args)
    {
        var filePath = args.GetProperty("file_path").GetString()!;
        if (!File.Exists(filePath)) return [];

        var resource = ResourceUtils.LoadResource(filePath);
        var root = resource.Regions["ModuleSettings"].Children["root"][0];
        var mods = root.Children.GetValueOrDefault("Mods")?[0]
                       .Children.GetValueOrDefault("ModuleShortDesc") ?? [];

        return mods.Select(m => new ModSettingsEntry(
            m.Attributes.TryGetValue("UUID", out var u) ? u.Value?.ToString() ?? "" : "",
            m.Attributes.TryGetValue("Name", out var n) ? n.Value?.ToString() ?? "" : "",
            m.Attributes.TryGetValue("Folder", out var f) ? f.Value?.ToString() ?? "" : "",
            m.Attributes.TryGetValue("Version64", out var v) ? v.Value?.ToString() ?? "" : ""
        )).ToList();
    }
}
```

**Step 6: 创建 WriteModSettingsCommand**

```csharp
// src-sidecar/Commands/WriteModSettingsCommand.cs
using System.Text.Json;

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
          <attribute id="MD5" type="LSString" value=""/>
          <attribute id="Name" type="LSString" value="{1}"/>
          <attribute id="UUID" type="guid" value="{2}"/>
          <attribute id="Version64" type="int64" value="{3}"/>
        </node>
        """;

    public static bool Execute(JsonElement args)
    {
        var filePath = args.GetProperty("file_path").GetString()!;
        var mods = args.GetProperty("mods").EnumerateArray();
        var nodes = string.Join("\n", mods.Select(m =>
            string.Format(ModNode,
                m.GetProperty("folder").GetString(),
                m.GetProperty("name").GetString(),
                m.GetProperty("uuid").GetString(),
                m.GetProperty("version").GetString()
            )));
        File.WriteAllText(filePath, string.Format(Template, nodes));
        return true;
    }
}
```

**Step 7: 创建 Program.cs 主入口**

```csharp
// src-sidecar/Program.cs
using System.Text.Json;
using BG3Sidecar.Commands;
using BG3Sidecar.Models;

var options = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };

while (true)
{
    var line = Console.ReadLine();
    if (line == null) break;

    SidecarResponse<object> response;
    try
    {
        var request = JsonSerializer.Deserialize<SidecarRequest>(line, options)!;
        object data = request.Command switch
        {
            "load_mods"           => LoadModsCommand.Execute(request.Args),
            "parse_mod_settings"  => ParseModSettingsCommand.Execute(request.Args),
            "write_mod_settings"  => WriteModSettingsCommand.Execute(request.Args),
            _                     => throw new NotSupportedException($"未知命令: {request.Command}")
        };
        response = new SidecarResponse<object>(true, data, null);
    }
    catch (Exception ex)
    {
        response = new SidecarResponse<object>(false, null, ex.Message);
    }

    Console.WriteLine(JsonSerializer.Serialize(response));
    Console.Out.Flush();
}
```

**Step 8: 构建 Sidecar 并放入 Tauri binaries**

```bash
cd src-sidecar
dotnet publish -c Release -r win-x64 -o ../src-tauri/binaries/
# 重命名为 Tauri sidecar 约定格式
mv ../src-tauri/binaries/bg3mm-sidecar.exe ../src-tauri/binaries/bg3mm-sidecar-x86_64-pc-windows-msvc.exe
```

**Step 9: 提交**

```bash
git add src-sidecar/ src-tauri/binaries/
git commit -m "feat: 添加 C# Sidecar 处理 LSLib 文件解析"
```

---

## Task 3: Rust 后端 - 数据模型与 Sidecar 通信层

**Files:**

- Create: `src-tauri/src/models/mod_data.rs`
- Create: `src-tauri/src/models/profile.rs`
- Create: `src-tauri/src/models/load_order.rs`
- Create: `src-tauri/src/models/settings.rs`
- Create: `src-tauri/src/models/mod.rs`
- Create: `src-tauri/src/services/sidecar.rs`

**Step 1: 定义核心数据模型**

```rust
// src-tauri/src/models/mod_data.rs
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModData {
    pub uuid: String,
    pub name: String,
    pub author: String,
    pub description: String,
    pub version: String,
    pub folder: String,
    pub file_name: String,
    pub mod_type: String,
    pub dependencies: Vec<String>,
    pub is_active: bool,
    pub is_force_loaded: bool,
    pub workshop_id: Option<String>,
    pub nexus_mod_id: Option<u64>,
    pub last_updated: Option<String>,
}
```

```rust
// src-tauri/src/models/load_order.rs
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoadOrderEntry { pub uuid: String, pub name: String }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LoadOrder {
    pub name: String,
    pub file_path: Option<String>,
    pub order: Vec<LoadOrderEntry>,
    pub is_mod_settings: bool,
}
```

```rust
// src-tauri/src/models/settings.rs
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AppSettings {
    pub game_data_path: String,
    pub game_executable_path: String,
    pub mods_path: String,
    pub profiles_path: String,
    pub nexus_mods_api_key: String,
    pub theme: String,           // "dark" | "light"
    pub language: String,        // "zh-CN"
    pub auto_check_updates: bool,
    pub workshop_enabled: bool,
    pub nexus_enabled: bool,
}
```

**Step 2: 创建 Sidecar 通信服务**

```rust
// src-tauri/src/services/sidecar.rs
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::AppHandle;
use tauri_plugin_shell::ShellExt;
use anyhow::Result;

#[derive(Serialize)]
struct SidecarRequest<'a> {
    command: &'a str,
    args: Value,
}

#[derive(Deserialize)]
struct SidecarResponse<T> {
    success: bool,
    data: Option<T>,
    error: Option<String>,
}

pub async fn call_sidecar<T: for<'de> Deserialize<'de>>(
    app: &AppHandle,
    command: &str,
    args: Value,
) -> Result<T> {
    let sidecar = app.shell().sidecar("bg3mm-sidecar")?;
    let request = serde_json::to_string(&SidecarRequest { command, args })?;

    let (mut rx, _child) = sidecar.spawn()?;
    // 写入请求并读取响应
    // 注意：实际实现需要持久化 sidecar 进程以提升性能
    // 此处为简化版本
    while let Some(event) = rx.recv().await {
        if let tauri_plugin_shell::process::CommandEvent::Stdout(line) = event {
            let text = String::from_utf8_lossy(&line);
            let resp: SidecarResponse<T> = serde_json::from_str(&text)?;
            if resp.success {
                return Ok(resp.data.unwrap());
            } else {
                return Err(anyhow::anyhow!(resp.error.unwrap_or_default()));
            }
        }
    }
    Err(anyhow::anyhow!("Sidecar 无响应"))
}
```

**Step 3: 提交**

```bash
git add src-tauri/src/
git commit -m "feat: Rust 数据模型与 Sidecar 通信层"
```

---

## Task 4: Rust 后端 - 系统服务（注册表、文件系统、Steam）

**Files:**

- Create: `src-tauri/src/services/registry.rs`
- Create: `src-tauri/src/services/file_system.rs`
- Create: `src-tauri/src/services/steam.rs`

**Step 1: 注册表服务（检测游戏路径）**

```rust
// src-tauri/src/services/registry.rs
use winreg::enums::*;
use winreg::RegKey;
use anyhow::Result;

pub fn find_steam_path() -> Option<String> {
    let paths = [
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Valve\Steam"),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Wow6432Node\Valve\Steam"),
    ];
    for (hive, path) in paths {
        if let Ok(key) = RegKey::predef(hive).open_subkey(path) {
            if let Ok(val) = key.get_value::<String, _>("InstallPath") {
                return Some(val);
            }
        }
    }
    None
}

pub fn find_gog_game_path(game_id: &str) -> Option<String> {
    let paths = [
        (HKEY_LOCAL_MACHINE, format!(r"SOFTWARE\GOG.com\Games\{}", game_id)),
        (HKEY_LOCAL_MACHINE, format!(r"SOFTWARE\Wow6432Node\GOG.com\Games\{}", game_id)),
    ];
    for (hive, path) in paths {
        if let Ok(key) = RegKey::predef(hive).open_subkey(&path) {
            if let Ok(val) = key.get_value::<String, _>("path") {
                return Some(val);
            }
        }
    }
    None
}

pub fn auto_detect_game_paths() -> (Option<String>, Option<String>) {
    // BG3 Steam App ID: 1086940
    let steam_path = find_steam_path();
    let game_path = steam_path.as_ref().and_then(|s| {
        let candidate = format!(r"{}\steamapps\common\Baldurs Gate 3", s);
        if std::path::Path::new(&candidate).exists() { Some(candidate) } else { None }
    });
    let gog_path = find_gog_game_path("1456460669");
    (game_path.or(gog_path), steam_path)
}
```

**Step 2: 文件系统服务**

```rust
// src-tauri/src/services/file_system.rs
use std::path::Path;
use anyhow::Result;

pub fn get_bg3_appdata_path() -> Option<String> {
    let appdata = std::env::var("LOCALAPPDATA").ok()?;
    let path = format!(r"{}\Larian Studios\Baldur's Gate 3", appdata);
    if Path::new(&path).exists() { Some(path) } else { None }
}

pub fn get_profiles_path() -> Option<String> {
    let base = get_bg3_appdata_path()?;
    let path = format!(r"{}\PlayerProfiles", base);
    if Path::new(&path).exists() { Some(path) } else { None }
}

pub fn get_mods_path() -> Option<String> {
    let base = get_bg3_appdata_path()?;
    let path = format!(r"{}\Mods", base);
    Some(path) // 即使不存在也返回路径
}

pub fn scan_profiles(profiles_path: &str) -> Vec<(String, String)> {
    // 返回 (profile_name, modsettings_path) 列表
    let mut profiles = vec![];
    if let Ok(entries) = std::fs::read_dir(profiles_path) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let settings = path.join("modsettings.lsx");
                if settings.exists() {
                    let name = path.file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("未知")
                        .to_string();
                    profiles.push((name, settings.to_string_lossy().to_string()));
                }
            }
        }
    }
    profiles
}
```

**Step 3: 提交**

```bash
git add src-tauri/src/services/
git commit -m "feat: 注册表和文件系统服务"
```

---

## Task 5: Rust 后端 - Tauri Commands

**Files:**

- Create: `src-tauri/src/commands/mod_commands.rs`
- Create: `src-tauri/src/commands/profile_commands.rs`
- Create: `src-tauri/src/commands/settings_commands.rs`
- Create: `src-tauri/src/commands/update_commands.rs`
- Create: `src-tauri/src/commands/mod.rs`
- Modify: `src-tauri/src/lib.rs`

**Step 1: Mod 相关命令**

```rust
// src-tauri/src/commands/mod_commands.rs
use crate::models::mod_data::ModData;
use crate::services::sidecar::call_sidecar;
use serde_json::json;
use tauri::AppHandle;

#[tauri::command]
pub async fn load_mods(app: AppHandle, mods_path: String, game_data_path: String) -> Result<Vec<ModData>, String> {
    call_sidecar(&app, "load_mods", json!({
        "mods_path": mods_path,
        "game_data_path": game_data_path
    })).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_mod_folder(mods_path: String) -> Result<(), String> {
    std::process::Command::new("explorer")
        .arg(&mods_path)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn launch_game(exe_path: String) -> Result<(), String> {
    std::process::Command::new(&exe_path)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}
```

**Step 2: Profile 相关命令**

```rust
// src-tauri/src/commands/profile_commands.rs
use crate::models::load_order::LoadOrder;
use crate::services::{file_system, sidecar::call_sidecar};
use serde_json::json;
use tauri::AppHandle;

#[tauri::command]
pub async fn get_profiles(profiles_path: String) -> Result<Vec<(String, String)>, String> {
    Ok(file_system::scan_profiles(&profiles_path))
}

#[tauri::command]
pub async fn parse_mod_settings(app: AppHandle, file_path: String) -> Result<Vec<serde_json::Value>, String> {
    call_sidecar(&app, "parse_mod_settings", json!({ "file_path": file_path }))
        .await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn write_mod_settings(app: AppHandle, file_path: String, mods: Vec<serde_json::Value>) -> Result<bool, String> {
    call_sidecar(&app, "write_mod_settings", json!({ "file_path": file_path, "mods": mods }))
        .await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn save_load_order(order: LoadOrder, file_path: String) -> Result<(), String> {
    let json = serde_json::to_string_pretty(&order).map_err(|e| e.to_string())?;
    std::fs::write(&file_path, json).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn load_load_order(file_path: String) -> Result<LoadOrder, String> {
    let content = std::fs::read_to_string(&file_path).map_err(|e| e.to_string())?;
    serde_json::from_str(&content).map_err(|e| e.to_string())
}
```

**Step 3: 设置命令**

```rust
// src-tauri/src/commands/settings_commands.rs
use crate::models::settings::AppSettings;
use crate::services::registry;

#[tauri::command]
pub fn auto_detect_paths() -> serde_json::Value {
    let (game_path, steam_path) = registry::auto_detect_game_paths();
    let mods_path = crate::services::file_system::get_mods_path();
    let profiles_path = crate::services::file_system::get_profiles_path();
    serde_json::json!({
        "game_path": game_path,
        "steam_path": steam_path,
        "mods_path": mods_path,
        "profiles_path": profiles_path,
    })
}

#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    open::that(&url).map_err(|e| e.to_string())
}
```

**Step 4: 注册所有命令到 lib.rs**

```rust
// src-tauri/src/lib.rs
mod commands;
mod models;
mod services;

use commands::{mod_commands::*, profile_commands::*, settings_commands::*};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            load_mods, open_mod_folder, launch_game,
            get_profiles, parse_mod_settings, write_mod_settings,
            save_load_order, load_load_order,
            auto_detect_paths, open_url,
        ])
        .run(tauri::generate_context!())
        .expect("运行 Tauri 应用时出错");
}
```

**Step 5: 提交**

```bash
git add src-tauri/src/
git commit -m "feat: Tauri commands 实现"
```

---

## Task 6: 前端 - TypeScript 类型定义与 API 层

**Files:**

- Create: `src/types/index.ts`
- Create: `src/api/tauri-api.ts`

**Step 1: 定义 TypeScript 类型**

```typescript
// src/types/index.ts
export interface ModData {
  uuid: string
  name: string
  author: string
  description: string
  version: string
  folder: string
  fileName: string
  modType: string
  dependencies: string[]
  isActive: boolean
  isForceLoaded: boolean
  workshopId?: string
  nexusModId?: number
  lastUpdated?: string
}

export interface LoadOrderEntry {
  uuid: string
  name: string
}

export interface LoadOrder {
  name: string
  filePath?: string
  order: LoadOrderEntry[]
  isModSettings: boolean
}

export interface ProfileInfo {
  name: string
  modSettingsPath: string
}

export interface AppSettings {
  gameDataPath: string
  gameExecutablePath: string
  modsPath: string
  profilesPath: string
  nexusModsApiKey: string
  theme: 'dark' | 'light'
  autoCheckUpdates: boolean
  workshopEnabled: boolean
  nexusEnabled: boolean
}

export interface DetectedPaths {
  gamePath?: string
  steamPath?: string
  modsPath?: string
  profilesPath?: string
}
```

**Step 2: 封装 Tauri API 调用**

```typescript
// src/api/tauri-api.ts
import { invoke } from '@tauri-apps/api/core'
import type { ModData, LoadOrder, AppSettings, DetectedPaths } from '../types'

export const modApi = {
  loadMods: (modsPath: string, gameDataPath: string) =>
    invoke<ModData[]>('load_mods', { modsPath, gameDataPath }),
  openModFolder: (modsPath: string) => invoke<void>('open_mod_folder', { modsPath }),
  launchGame: (exePath: string) => invoke<void>('launch_game', { exePath }),
}

export const profileApi = {
  getProfiles: (profilesPath: string) =>
    invoke<[string, string][]>('get_profiles', { profilesPath }),
  parseModSettings: (filePath: string) => invoke<any[]>('parse_mod_settings', { filePath }),
  writeModSettings: (filePath: string, mods: any[]) =>
    invoke<boolean>('write_mod_settings', { filePath, mods }),
  saveLoadOrder: (order: LoadOrder, filePath: string) =>
    invoke<void>('save_load_order', { order, filePath }),
  loadLoadOrder: (filePath: string) => invoke<LoadOrder>('load_load_order', { filePath }),
}

export const settingsApi = {
  autoDetectPaths: () => invoke<DetectedPaths>('auto_detect_paths'),
  openUrl: (url: string) => invoke<void>('open_url', { url }),
}
```

**Step 3: 提交**

```bash
git add src/types/ src/api/
git commit -m "feat: TypeScript 类型定义与 Tauri API 封装"
```

---

## Task 7: 前端 - Zustand 状态管理

**Files:**

- Create: `src/stores/modStore.ts`
- Create: `src/stores/settingsStore.ts`
- Create: `src/stores/uiStore.ts`

**Step 1: Mod 状态 Store**

```typescript
// src/stores/modStore.ts
import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { ModData, LoadOrder } from '../types'
import { modApi, profileApi } from '../api/tauri-api'

interface ModStore {
  allMods: ModData[]
  activeMods: ModData[]
  inactiveMods: ModData[]
  loadOrders: LoadOrder[]
  currentOrderName: string
  isLoading: boolean
  activeFilter: string
  inactiveFilter: string
  setActiveFilter: (v: string) => void
  setInactiveFilter: (v: string) => void
  loadMods: (modsPath: string, gameDataPath: string) => Promise<void>
  activateMod: (uuid: string) => void
  deactivateMod: (uuid: string) => void
  reorderActiveMods: (newOrder: ModData[]) => void
  saveToModSettings: (filePath: string) => Promise<void>
}

export const useModStore = create<ModStore>()(
  immer((set, get) => ({
    allMods: [],
    activeMods: [],
    inactiveMods: [],
    loadOrders: [],
    currentOrderName: '当前顺序',
    isLoading: false,
    activeFilter: '',
    inactiveFilter: '',

    setActiveFilter: (v) =>
      set((s) => {
        s.activeFilter = v
      }),
    setInactiveFilter: (v) =>
      set((s) => {
        s.inactiveFilter = v
      }),

    loadMods: async (modsPath, gameDataPath) => {
      set((s) => {
        s.isLoading = true
      })
      try {
        const mods = await modApi.loadMods(modsPath, gameDataPath)
        set((s) => {
          s.allMods = mods
          s.inactiveMods = mods.filter((m) => !m.isActive)
          s.activeMods = mods.filter((m) => m.isActive)
          s.isLoading = false
        })
      } catch (e) {
        set((s) => {
          s.isLoading = false
        })
        throw e
      }
    },

    activateMod: (uuid) =>
      set((s) => {
        const mod = s.inactiveMods.find((m) => m.uuid === uuid)
        if (mod) {
          mod.isActive = true
          s.activeMods.push(mod)
          s.inactiveMods = s.inactiveMods.filter((m) => m.uuid !== uuid)
        }
      }),

    deactivateMod: (uuid) =>
      set((s) => {
        const mod = s.activeMods.find((m) => m.uuid === uuid)
        if (mod) {
          mod.isActive = false
          s.inactiveMods.push(mod)
          s.activeMods = s.activeMods.filter((m) => m.uuid !== uuid)
        }
      }),

    reorderActiveMods: (newOrder) =>
      set((s) => {
        s.activeMods = newOrder
      }),

    saveToModSettings: async (filePath) => {
      const { activeMods } = get()
      const mods = activeMods.map((m) => ({
        uuid: m.uuid,
        name: m.name,
        folder: m.folder,
        version: m.version,
      }))
      await profileApi.writeModSettings(filePath, mods)
    },
  })),
)
```

**Step 2: 设置 Store（持久化到 Tauri Store）**

```typescript
// src/stores/settingsStore.ts
import { create } from 'zustand'
import { Store } from '@tauri-apps/plugin-store'
import type { AppSettings } from '../types'

const store = new Store('settings.json')

const defaultSettings: AppSettings = {
  gameDataPath: '',
  gameExecutablePath: '',
  modsPath: '',
  profilesPath: '',
  nexusModsApiKey: '',
  theme: 'dark',
  autoCheckUpdates: true,
  workshopEnabled: true,
  nexusEnabled: false,
}

interface SettingsStore {
  settings: AppSettings
  currentProfile: string
  currentProfilePath: string
  load: () => Promise<void>
  save: (partial: Partial<AppSettings>) => Promise<void>
  setProfile: (name: string, path: string) => void
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: defaultSettings,
  currentProfile: '',
  currentProfilePath: '',

  load: async () => {
    const saved = await store.get<AppSettings>('app_settings')
    if (saved) set({ settings: { ...defaultSettings, ...saved } })
  },

  save: async (partial) => {
    const next = { ...get().settings, ...partial }
    set({ settings: next })
    await store.set('app_settings', next)
    await store.save()
  },

  setProfile: (name, path) => set({ currentProfile: name, currentProfilePath: path }),
}))
```

**Step 3: UI 状态 Store**

```typescript
// src/stores/uiStore.ts
import { create } from 'zustand'

type Tab = 'mods' | 'updates' | 'settings'
type AlertType = 'info' | 'success' | 'warning' | 'error'

interface Alert {
  type: AlertType
  message: string
  id: number
}

interface UIStore {
  activeTab: Tab
  alerts: Alert[]
  isLoading: boolean
  loadingMessage: string
  selectedActiveMod: string | null
  selectedInactiveMod: string | null
  setTab: (tab: Tab) => void
  addAlert: (type: AlertType, message: string) => void
  removeAlert: (id: number) => void
  setLoading: (loading: boolean, message?: string) => void
  selectActiveMod: (uuid: string | null) => void
  selectInactiveMod: (uuid: string | null) => void
}

export const useUIStore = create<UIStore>((set) => ({
  activeTab: 'mods',
  alerts: [],
  isLoading: false,
  loadingMessage: '',
  selectedActiveMod: null,
  selectedInactiveMod: null,

  setTab: (tab) => set({ activeTab: tab }),
  addAlert: (type, message) =>
    set((s) => ({
      alerts: [...s.alerts, { type, message, id: Date.now() }],
    })),
  removeAlert: (id) => set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) })),
  setLoading: (isLoading, loadingMessage = '') => set({ isLoading, loadingMessage }),
  selectActiveMod: (uuid) => set({ selectedActiveMod: uuid }),
  selectInactiveMod: (uuid) => set({ selectedInactiveMod: uuid }),
}))
```

**Step 4: 提交**

```bash
git add src/stores/
git commit -m "feat: Zustand 状态管理 stores"
```

---

## Task 8: 前端 - 通用 UI 组件

**Files:**

- Create: `src/components/common/Button.tsx`
- Create: `src/components/common/Input.tsx`
- Create: `src/components/common/AlertBar.tsx`
- Create: `src/components/common/LoadingOverlay.tsx`
- Create: `src/components/common/Tooltip.tsx`
- Create: `src/components/common/Badge.tsx`
- Create: `src/components/common/index.ts`

**Step 1: Button 组件**

```tsx
// src/components/common/Button.tsx
import { clsx } from 'clsx'
import type { ButtonHTMLAttributes } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...props
}: Props) {
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 rounded font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50 disabled:cursor-not-allowed',
        {
          'bg-amber-600 hover:bg-amber-500 text-white': variant === 'primary',
          'bg-zinc-700 hover:bg-zinc-600 text-zinc-100': variant === 'secondary',
          'hover:bg-zinc-700 text-zinc-300': variant === 'ghost',
          'bg-red-700 hover:bg-red-600 text-white': variant === 'danger',
          'px-2 py-1 text-xs': size === 'sm',
          'px-3 py-1.5 text-sm': size === 'md',
          'px-4 py-2 text-base': size === 'lg',
        },
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
```

**Step 2: Input 组件**

```tsx
// src/components/common/Input.tsx
import { clsx } from 'clsx'
import type { InputHTMLAttributes } from 'react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export function Input({ label, error, className, ...props }: Props) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-xs text-zinc-400">{label}</label>}
      <input
        className={clsx(
          'bg-zinc-800 border border-zinc-600 rounded px-2.5 py-1.5 text-sm text-zinc-100 placeholder-zinc-500',
          'focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500',
          error && 'border-red-500',
          className,
        )}
        {...props}
      />
      {error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  )
}
```

**Step 3: AlertBar 组件**

```tsx
// src/components/common/AlertBar.tsx
import { X, Info, CheckCircle, AlertTriangle, AlertCircle } from 'lucide-react'
import { useUIStore } from '../../stores/uiStore'

const icons = {
  info: Info,
  success: CheckCircle,
  warning: AlertTriangle,
  error: AlertCircle,
}
const colors = {
  info: 'bg-blue-900/50 border-blue-700 text-blue-200',
  success: 'bg-green-900/50 border-green-700 text-green-200',
  warning: 'bg-amber-900/50 border-amber-700 text-amber-200',
  error: 'bg-red-900/50 border-red-700 text-red-200',
}

export function AlertBar() {
  const { alerts, removeAlert } = useUIStore()
  if (!alerts.length) return null
  return (
    <div className="flex flex-col gap-1 px-3 py-2">
      {alerts.map((alert) => {
        const Icon = icons[alert.type]
        return (
          <div
            key={alert.id}
            className={`flex items-center gap-2 px-3 py-2 rounded border text-sm ${colors[alert.type]}`}
          >
            <Icon size={14} className="shrink-0" />
            <span className="flex-1">{alert.message}</span>
            <button onClick={() => removeAlert(alert.id)} className="hover:opacity-70">
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
```

**Step 4: LoadingOverlay 组件**

```tsx
// src/components/common/LoadingOverlay.tsx
import { useUIStore } from '../../stores/uiStore'

export function LoadingOverlay() {
  const { isLoading, loadingMessage } = useUIStore()
  if (!isLoading) return null
  return (
    <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center z-50 gap-3">
      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
      {loadingMessage && <p className="text-zinc-300 text-sm">{loadingMessage}</p>}
    </div>
  )
}
```

**Step 5: Badge 组件**

```tsx
// src/components/common/Badge.tsx
import { clsx } from 'clsx'

interface Props {
  children: React.ReactNode
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info'
}

export function Badge({ children, variant = 'default' }: Props) {
  return (
    <span
      className={clsx('inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium', {
        'bg-zinc-700 text-zinc-300': variant === 'default',
        'bg-green-900 text-green-300': variant === 'success',
        'bg-amber-900 text-amber-300': variant === 'warning',
        'bg-red-900 text-red-300': variant === 'error',
        'bg-blue-900 text-blue-300': variant === 'info',
      })}
    >
      {children}
    </span>
  )
}
```

**Step 6: 导出 index**

```typescript
// src/components/common/index.ts
export { Button } from './Button'
export { Input } from './Input'
export { AlertBar } from './AlertBar'
export { LoadingOverlay } from './LoadingOverlay'
export { Badge } from './Badge'
```

**Step 7: 提交**

```bash
git add src/components/common/
git commit -m "feat: 通用 UI 组件库"
```

---

## Task 9: 前端 - Mod 列表组件（核心 UI）

**Files:**

- Create: `src/components/mod-list/ModItem.tsx`
- Create: `src/components/mod-list/ModList.tsx`
- Create: `src/components/mod-list/ModDetailPanel.tsx`
- Create: `src/components/mod-list/SortableModItem.tsx`

**Step 1: ModItem - 单个 Mod 条目**

```tsx
// src/components/mod-list/ModItem.tsx
import { clsx } from 'clsx'
import { GripVertical, AlertTriangle } from 'lucide-react'
import { Badge } from '../common'
import type { ModData } from '../../types'

interface Props {
  mod: ModData
  isSelected: boolean
  isDragging?: boolean
  dragHandleProps?: Record<string, unknown>
  onClick: () => void
  onDoubleClick: () => void
}

export function ModItem({
  mod,
  isSelected,
  isDragging,
  dragHandleProps,
  onClick,
  onDoubleClick,
}: Props) {
  const hasMissingDeps = mod.dependencies.length > 0 // 简化：实际需检查是否缺失

  return (
    <div
      className={clsx(
        'flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer select-none group',
        'hover:bg-zinc-700/60 transition-colors',
        isSelected && 'bg-zinc-700 ring-1 ring-amber-500/50',
        isDragging && 'opacity-50 bg-zinc-700',
      )}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
    >
      {dragHandleProps && (
        <span
          {...dragHandleProps}
          className="text-zinc-600 hover:text-zinc-400 cursor-grab active:cursor-grabbing"
        >
          <GripVertical size={14} />
        </span>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-zinc-100 truncate">{mod.name}</span>
          {mod.isForceLoaded && <Badge variant="info">强制</Badge>}
          {hasMissingDeps && <AlertTriangle size={12} className="text-amber-400 shrink-0" />}
        </div>
        <div className="text-xs text-zinc-500 truncate">{mod.author || '未知作者'}</div>
      </div>
      <span className="text-xs text-zinc-600 shrink-0">{mod.version}</span>
    </div>
  )
}
```

**Step 2: SortableModItem - 可拖拽包装**

```tsx
// src/components/mod-list/SortableModItem.tsx
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ModItem } from './ModItem'
import type { ModData } from '../../types'

interface Props {
  mod: ModData
  isSelected: boolean
  onClick: () => void
  onDoubleClick: () => void
}

export function SortableModItem({ mod, isSelected, onClick, onDoubleClick }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: mod.uuid,
  })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <ModItem
        mod={mod}
        isSelected={isSelected}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
      />
    </div>
  )
}
```

**Step 3: ModList - 列表容器（支持拖拽排序）**

```tsx
// src/components/mod-list/ModList.tsx
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { SortableModItem } from './SortableModItem'
import { ModItem } from './ModItem'
import { Input } from '../common'
import { Search } from 'lucide-react'
import type { ModData } from '../../types'

interface Props {
  title: string
  mods: ModData[]
  selectedUuid: string | null
  filter: string
  sortable?: boolean
  onFilterChange: (v: string) => void
  onSelect: (uuid: string) => void
  onActivate: (uuid: string) => void // 双击激活/停用
  onReorder?: (mods: ModData[]) => void
  count?: number
}

export function ModList({
  title,
  mods,
  selectedUuid,
  filter,
  sortable,
  onFilterChange,
  onSelect,
  onActivate,
  onReorder,
  count,
}: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const filtered = mods.filter((m) => m.name.toLowerCase().includes(filter.toLowerCase()))

  function handleDragEnd(event: any) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIdx = mods.findIndex((m) => m.uuid === active.id)
      const newIdx = mods.findIndex((m) => m.uuid === over.id)
      onReorder?.(arrayMove(mods, oldIdx, newIdx))
    }
  }

  return (
    <div className="flex flex-col h-full bg-zinc-900 rounded-lg border border-zinc-700/50">
      <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-700/50">
        <span className="text-sm font-medium text-zinc-300">{title}</span>
        <span className="text-xs text-zinc-500">{count ?? mods.length} 个模组</span>
      </div>
      <div className="px-2 py-1.5 border-b border-zinc-700/30">
        <div className="relative">
          <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={filter}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder="搜索模组..."
            className="w-full bg-zinc-800 border border-zinc-700 rounded pl-6 pr-2 py-1 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-1 space-y-0.5">
        {sortable ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={filtered.map((m) => m.uuid)}
              strategy={verticalListSortingStrategy}
            >
              {filtered.map((mod) => (
                <SortableModItem
                  key={mod.uuid}
                  mod={mod}
                  isSelected={selectedUuid === mod.uuid}
                  onClick={() => onSelect(mod.uuid)}
                  onDoubleClick={() => onActivate(mod.uuid)}
                />
              ))}
            </SortableContext>
          </DndContext>
        ) : (
          filtered.map((mod) => (
            <ModItem
              key={mod.uuid}
              mod={mod}
              isSelected={selectedUuid === mod.uuid}
              onClick={() => onSelect(mod.uuid)}
              onDoubleClick={() => onActivate(mod.uuid)}
            />
          ))
        )}
        {filtered.length === 0 && (
          <div className="text-center text-zinc-600 text-sm py-8">
            {filter ? '没有匹配的模组' : '暂无模组'}
          </div>
        )}
      </div>
    </div>
  )
}
```

**Step 4: ModDetailPanel - 模组详情面板**

```tsx
// src/components/mod-list/ModDetailPanel.tsx
import { ExternalLink } from 'lucide-react'
import { Badge, Button } from '../common'
import { settingsApi } from '../../api/tauri-api'
import type { ModData } from '../../types'

interface Props {
  mod: ModData | null
}

export function ModDetailPanel({ mod }: Props) {
  if (!mod)
    return (
      <div className="flex items-center justify-center h-full text-zinc-600 text-sm">
        选择一个模组查看详情
      </div>
    )

  return (
    <div className="p-4 space-y-3 overflow-y-auto h-full">
      <div>
        <h3 className="text-base font-semibold text-zinc-100">{mod.name}</h3>
        <p className="text-sm text-zinc-400">{mod.author || '未知作者'}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{mod.modType === 'Adventure' ? '冒险' : '模组'}</Badge>
        <Badge variant="info">v{mod.version}</Badge>
        {mod.isForceLoaded && <Badge variant="warning">强制加载</Badge>}
      </div>
      {mod.description && (
        <p className="text-xs text-zinc-400 leading-relaxed">{mod.description}</p>
      )}
      <div className="space-y-1 text-xs text-zinc-500">
        <div>
          <span className="text-zinc-400">UUID：</span>
          {mod.uuid}
        </div>
        <div>
          <span className="text-zinc-400">文件：</span>
          {mod.fileName}
        </div>
        {mod.lastUpdated && (
          <div>
            <span className="text-zinc-400">更新时间：</span>
            {mod.lastUpdated}
          </div>
        )}
      </div>
      {mod.workshopId && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            settingsApi.openUrl(
              `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`,
            )
          }
        >
          <ExternalLink size={12} /> Steam 创意工坊
        </Button>
      )}
      {mod.nexusModId && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            settingsApi.openUrl(`https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}`)
          }
        >
          <ExternalLink size={12} /> Nexus Mods
        </Button>
      )}
    </div>
  )
}
```

**Step 5: 提交**

```bash
git add src/components/mod-list/
git commit -m "feat: Mod 列表核心 UI 组件"
```

---

## Task 10: 前端 - 顶部工具栏与菜单

**Files:**

- Create: `src/components/layout/Toolbar.tsx`
- Create: `src/components/layout/ProfileSelector.tsx`

**Step 1: ProfileSelector 组件**

```tsx
// src/components/layout/ProfileSelector.tsx
import { useState, useEffect } from 'react'
import { ChevronDown, User } from 'lucide-react'
import { profileApi } from '../../api/tauri-api'
import { useSettingsStore } from '../../stores/settingsStore'

export function ProfileSelector() {
  const [profiles, setProfiles] = useState<[string, string][]>([])
  const [open, setOpen] = useState(false)
  const { settings, currentProfile, setProfile } = useSettingsStore()

  useEffect(() => {
    if (settings.profilesPath) {
      profileApi
        .getProfiles(settings.profilesPath)
        .then(setProfiles)
        .catch(() => {})
    }
  }, [settings.profilesPath])

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 rounded text-sm text-zinc-200 transition-colors"
      >
        <User size={13} />
        <span className="max-w-32 truncate">{currentProfile || '选择配置文件'}</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="absolute top-full mt-1 left-0 bg-zinc-800 border border-zinc-600 rounded shadow-xl z-50 min-w-48">
          {profiles.length === 0 ? (
            <div className="px-3 py-2 text-xs text-zinc-500">未找到配置文件</div>
          ) : (
            profiles.map(([name, path]) => (
              <button
                key={path}
                className="w-full text-left px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-700 transition-colors"
                onClick={() => {
                  setProfile(name, path)
                  setOpen(false)
                }}
              >
                {name}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
```

**Step 2: Toolbar 组件**

```tsx
// src/components/layout/Toolbar.tsx
import { Play, FolderOpen, Save, RefreshCw, Settings, Download } from 'lucide-react'
import { Button } from '../common'
import { ProfileSelector } from './ProfileSelector'
import { useModStore } from '../../stores/modStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useUIStore } from '../../stores/uiStore'
import { modApi } from '../../api/tauri-api'

export function Toolbar() {
  const { loadMods, saveToModSettings } = useModStore()
  const { settings, currentProfilePath } = useSettingsStore()
  const { setLoading, addAlert, setTab } = useUIStore()

  async function handleRefresh() {
    if (!settings.modsPath) {
      addAlert('warning', '请先在设置中配置模组路径')
      return
    }
    setLoading(true, '正在加载模组...')
    try {
      await loadMods(settings.modsPath, settings.gameDataPath)
      addAlert('success', '模组加载完成')
    } catch (e: any) {
      addAlert('error', `加载失败：${e}`)
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    if (!currentProfilePath) {
      addAlert('warning', '请先选择配置文件')
      return
    }
    try {
      await saveToModSettings(currentProfilePath)
      addAlert('success', '加载顺序已保存')
    } catch (e: any) {
      addAlert('error', `保存失败：${e}`)
    }
  }

  async function handleLaunch() {
    if (!settings.gameExecutablePath) {
      addAlert('warning', '请先配置游戏路径')
      return
    }
    try {
      await modApi.launchGame(settings.gameExecutablePath)
    } catch (e: any) {
      addAlert('error', `启动失败：${e}`)
    }
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 bg-zinc-900 border-b border-zinc-700/50">
      {/* 左侧：配置文件选择 */}
      <ProfileSelector />
      <div className="w-px h-5 bg-zinc-700" />

      {/* 操作按钮 */}
      <Button size="sm" variant="ghost" onClick={handleRefresh} title="刷新模组列表">
        <RefreshCw size={14} /> 刷新
      </Button>
      <Button size="sm" variant="ghost" onClick={handleSave} title="保存加载顺序">
        <Save size={14} /> 保存顺序
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => modApi.openModFolder(settings.modsPath)}
        title="打开模组文件夹"
      >
        <FolderOpen size={14} /> 模组文件夹
      </Button>

      <div className="flex-1" />

      {/* 右侧 */}
      <Button size="sm" variant="ghost" onClick={() => setTab('updates')} title="检查更新">
        <Download size={14} /> 检查更新
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setTab('settings')} title="设置">
        <Settings size={14} />
      </Button>
      <Button size="sm" variant="primary" onClick={handleLaunch}>
        <Play size={14} /> 启动游戏
      </Button>
    </div>
  )
}
```

**Step 3: 提交**

```bash
git add src/components/layout/
git commit -m "feat: 顶部工具栏与配置文件选择器"
```

---

## Task 11: 前端 - 主 Mod 管理视图

**Files:**

- Create: `src/components/layout/MainModView.tsx`

**Step 1: 主视图（双列 + 详情面板）**

```tsx
// src/components/layout/MainModView.tsx
import { useModStore } from '../../stores/modStore'
import { useUIStore } from '../../stores/uiStore'
import { ModList } from '../mod-list/ModList'
import { ModDetailPanel } from '../mod-list/ModDetailPanel'
import { Button } from '../common'
import { ChevronRight, ChevronLeft } from 'lucide-react'

export function MainModView() {
  const {
    activeMods,
    inactiveMods,
    activeFilter,
    inactiveFilter,
    setActiveFilter,
    setInactiveFilter,
    activateMod,
    deactivateMod,
    reorderActiveMods,
  } = useModStore()
  const { selectedActiveMod, selectedInactiveMod, selectActiveMod, selectInactiveMod } =
    useUIStore()

  const selectedMod =
    activeMods.find((m) => m.uuid === selectedActiveMod) ||
    inactiveMods.find((m) => m.uuid === selectedInactiveMod) ||
    null

  function handleActivate(uuid: string) {
    activateMod(uuid)
    selectInactiveMod(null)
    selectActiveMod(uuid)
  }

  function handleDeactivate(uuid: string) {
    deactivateMod(uuid)
    selectActiveMod(null)
    selectInactiveMod(uuid)
  }

  return (
    <div className="flex h-full gap-2 p-2">
      {/* 已激活模组列表 */}
      <div className="flex-1 min-w-0">
        <ModList
          title="已激活模组"
          mods={activeMods}
          selectedUuid={selectedActiveMod}
          filter={activeFilter}
          sortable
          onFilterChange={setActiveFilter}
          onSelect={selectActiveMod}
          onActivate={handleDeactivate}
          onReorder={reorderActiveMods}
        />
      </div>

      {/* 中间操作按钮 */}
      <div className="flex flex-col items-center justify-center gap-2 py-4">
        <Button
          size="sm"
          variant="ghost"
          disabled={!selectedInactiveMod}
          onClick={() => selectedInactiveMod && handleActivate(selectedInactiveMod)}
          title="激活选中模组"
        >
          <ChevronLeft size={16} />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!selectedActiveMod}
          onClick={() => selectedActiveMod && handleDeactivate(selectedActiveMod)}
          title="停用选中模组"
        >
          <ChevronRight size={16} />
        </Button>
      </div>

      {/* 未激活模组列表 */}
      <div className="flex-1 min-w-0">
        <ModList
          title="未激活模组"
          mods={inactiveMods}
          selectedUuid={selectedInactiveMod}
          filter={inactiveFilter}
          onFilterChange={setInactiveFilter}
          onSelect={selectInactiveMod}
          onActivate={handleActivate}
        />
      </div>

      {/* 详情面板 */}
      <div className="w-64 shrink-0 bg-zinc-900 rounded-lg border border-zinc-700/50">
        <div className="px-3 py-2 border-b border-zinc-700/50">
          <span className="text-sm font-medium text-zinc-300">模组详情</span>
        </div>
        <ModDetailPanel mod={selectedMod} />
      </div>
    </div>
  )
}
```

**Step 2: 提交**

```bash
git add src/components/layout/MainModView.tsx
git commit -m "feat: 主 Mod 管理双列视图"
```

---

## Task 12: 前端 - 设置页面

**Files:**

- Create: `src/components/settings/SettingsView.tsx`
- Create: `src/components/settings/PathSettings.tsx`
- Create: `src/components/settings/GeneralSettings.tsx`

**Step 1: PathSettings - 路径配置**

```tsx
// src/components/settings/PathSettings.tsx
import { useState } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { FolderOpen, Wand2 } from 'lucide-react'
import { Input, Button } from '../common'
import { useSettingsStore } from '../../stores/settingsStore'
import { settingsApi } from '../../api/tauri-api'
import { useUIStore } from '../../stores/uiStore'

export function PathSettings() {
  const { settings, save } = useSettingsStore()
  const { addAlert } = useUIStore()

  async function pickFolder(key: keyof typeof settings) {
    const selected = await open({ directory: true, multiple: false })
    if (selected) save({ [key]: selected as string })
  }

  async function pickFile(key: keyof typeof settings) {
    const selected = await open({
      multiple: false,
      filters: [{ name: '可执行文件', extensions: ['exe'] }],
    })
    if (selected) save({ [key]: selected as string })
  }

  async function autoDetect() {
    try {
      const paths = await settingsApi.autoDetectPaths()
      const updates: Partial<typeof settings> = {}
      if (paths.gamePath) updates.gameDataPath = `${paths.gamePath}\\Data`
      if (paths.gamePath) updates.gameExecutablePath = `${paths.gamePath}\\bin\\bg3.exe`
      if (paths.modsPath) updates.modsPath = paths.modsPath
      if (paths.profilesPath) updates.profilesPath = paths.profilesPath
      await save(updates)
      addAlert('success', '路径自动检测完成')
    } catch {
      addAlert('error', '自动检测失败，请手动配置路径')
    }
  }

  const PathRow = ({
    label,
    value,
    onPick,
  }: {
    label: string
    value: string
    onPick: () => void
  }) => (
    <div className="flex gap-2 items-end">
      <div className="flex-1">
        <Input label={label} value={value} readOnly placeholder="未配置" />
      </div>
      <Button size="sm" variant="ghost" onClick={onPick}>
        <FolderOpen size={14} />
      </Button>
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-zinc-300">路径配置</h3>
        <Button size="sm" variant="secondary" onClick={autoDetect}>
          <Wand2 size={13} /> 自动检测
        </Button>
      </div>
      <PathRow
        label="游戏数据目录"
        value={settings.gameDataPath}
        onPick={() => pickFolder('gameDataPath')}
      />
      <PathRow
        label="游戏可执行文件"
        value={settings.gameExecutablePath}
        onPick={() => pickFile('gameExecutablePath')}
      />
      <PathRow label="模组目录" value={settings.modsPath} onPick={() => pickFolder('modsPath')} />
      <PathRow
        label="配置文件目录"
        value={settings.profilesPath}
        onPick={() => pickFolder('profilesPath')}
      />
    </div>
  )
}
```

**Step 2: GeneralSettings - 通用设置**

```tsx
// src/components/settings/GeneralSettings.tsx
import { Input, Button } from '../common'
import { useSettingsStore } from '../../stores/settingsStore'

export function GeneralSettings() {
  const { settings, save } = useSettingsStore()

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium text-zinc-300">通用设置</h3>

      <div className="flex items-center justify-between py-2 border-b border-zinc-700/30">
        <div>
          <div className="text-sm text-zinc-200">主题</div>
          <div className="text-xs text-zinc-500">切换深色/浅色主题</div>
        </div>
        <div className="flex gap-1">
          {(['dark', 'light'] as const).map((t) => (
            <Button
              key={t}
              size="sm"
              variant={settings.theme === t ? 'primary' : 'ghost'}
              onClick={() => save({ theme: t })}
            >
              {t === 'dark' ? '深色' : '浅色'}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between py-2 border-b border-zinc-700/30">
        <div>
          <div className="text-sm text-zinc-200">自动检查更新</div>
          <div className="text-xs text-zinc-500">启动时自动检查模组更新</div>
        </div>
        <button
          onClick={() => save({ autoCheckUpdates: !settings.autoCheckUpdates })}
          className={`w-10 h-5 rounded-full transition-colors ${settings.autoCheckUpdates ? 'bg-amber-600' : 'bg-zinc-600'}`}
        >
          <div
            className={`w-4 h-4 bg-white rounded-full mx-0.5 transition-transform ${settings.autoCheckUpdates ? 'translate-x-5' : 'translate-x-0'}`}
          />
        </button>
      </div>

      <div className="space-y-1">
        <label className="text-xs text-zinc-400">Nexus Mods API Key</label>
        <Input
          type="password"
          value={settings.nexusModsApiKey}
          onChange={(e) => save({ nexusModsApiKey: e.target.value })}
          placeholder="输入 API Key 以启用 Nexus Mods 集成"
        />
        <p className="text-xs text-zinc-600">
          在{' '}
          <button
            className="text-amber-500 hover:underline"
            onClick={() =>
              import('../../api/tauri-api').then((m) =>
                m.settingsApi.openUrl('https://www.nexusmods.com/users/myaccount?tab=api'),
              )
            }
          >
            Nexus Mods 账户页面
          </button>{' '}
          获取 API Key
        </p>
      </div>
    </div>
  )
}
```

**Step 3: SettingsView - 设置主视图**

```tsx
// src/components/settings/SettingsView.tsx
import { PathSettings } from './PathSettings'
import { GeneralSettings } from './GeneralSettings'

export function SettingsView() {
  return (
    <div className="h-full overflow-y-auto p-4">
      <h2 className="text-base font-semibold text-zinc-100 mb-4">设置</h2>
      <div className="max-w-2xl space-y-8">
        <PathSettings />
        <div className="border-t border-zinc-700/50" />
        <GeneralSettings />
      </div>
    </div>
  )
}
```

**Step 4: 提交**

```bash
git add src/components/settings/
git commit -m "feat: 设置页面（路径配置 + 通用设置）"
```

---

## Task 13: 前端 - 更新检查视图

**Files:**

- Create: `src/components/updates/UpdatesView.tsx`

**Step 1: 更新视图**

```tsx
// src/components/updates/UpdatesView.tsx
import { useState } from 'react'
import { RefreshCw, ExternalLink, ArrowUp } from 'lucide-react'
import { Button, Badge } from '../common'
import { useModStore } from '../../stores/modStore'
import { settingsApi } from '../../api/tauri-api'

export function UpdatesView() {
  const { allMods } = useModStore()
  const [checking, setChecking] = useState(false)

  // 有 workshopId 或 nexusModId 的模组才能检查更新
  const updatableMods = allMods.filter((m) => m.workshopId || m.nexusModId)

  async function checkUpdates() {
    setChecking(true)
    // TODO: 调用 Rust 后端检查更新
    await new Promise((r) => setTimeout(r, 1500))
    setChecking(false)
  }

  return (
    <div className="h-full flex flex-col p-4 gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-100">模组更新</h2>
        <Button size="sm" variant="secondary" onClick={checkUpdates} disabled={checking}>
          <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
          {checking ? '检查中...' : '检查更新'}
        </Button>
      </div>

      {updatableMods.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-zinc-600 text-sm">
          没有可检查更新的模组（需要 Steam Workshop 或 Nexus Mods 链接）
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-1">
          {updatableMods.map((mod) => (
            <div
              key={mod.uuid}
              className="flex items-center gap-3 px-3 py-2 bg-zinc-900 rounded border border-zinc-700/50"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm text-zinc-200 truncate">{mod.name}</div>
                <div className="text-xs text-zinc-500">当前版本：{mod.version}</div>
              </div>
              <div className="flex items-center gap-2">
                {mod.workshopId && <Badge variant="info">Steam</Badge>}
                {mod.nexusModId && <Badge>Nexus</Badge>}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (mod.workshopId)
                      settingsApi.openUrl(
                        `https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`,
                      )
                    else if (mod.nexusModId)
                      settingsApi.openUrl(
                        `https://www.nexusmods.com/baldursgate3/mods/${mod.nexusModId}`,
                      )
                  }}
                >
                  <ExternalLink size={12} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
```

**Step 2: 提交**

```bash
git add src/components/updates/
git commit -m "feat: 更新检查视图"
```

---

## Task 14: 前端 - App 根组件与路由组装

**Files:**

- Create: `src/App.tsx`
- Create: `src/main.tsx`
- Modify: `index.html`

**Step 1: App.tsx 根组件**

```tsx
// src/App.tsx
import { useEffect } from 'react'
import { Toolbar } from './components/layout/Toolbar'
import { MainModView } from './components/layout/MainModView'
import { SettingsView } from './components/settings/SettingsView'
import { UpdatesView } from './components/updates/UpdatesView'
import { AlertBar } from './components/common/AlertBar'
import { LoadingOverlay } from './components/common/LoadingOverlay'
import { useUIStore } from './stores/uiStore'
import { useSettingsStore } from './stores/settingsStore'

export default function App() {
  const { activeTab } = useUIStore()
  const { load } = useSettingsStore()

  useEffect(() => {
    load()
  }, [])

  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-zinc-100 overflow-hidden relative select-none">
      <Toolbar />
      <AlertBar />
      <div className="flex-1 min-h-0">
        {activeTab === 'mods' && <MainModView />}
        {activeTab === 'settings' && <SettingsView />}
        {activeTab === 'updates' && <UpdatesView />}
      </div>
      <LoadingOverlay />
    </div>
  )
}
```

**Step 2: main.tsx**

```tsx
// src/main.tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
```

**Step 3: index.css（Tailwind 入口）**

```css
/* src/index.css */
@import 'tailwindcss';

/* 自定义滚动条 */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: #3f3f46;
  border-radius: 3px;
}
::-webkit-scrollbar-thumb:hover {
  background: #52525b;
}

/* 禁用默认拖拽高亮 */
* {
  -webkit-user-drag: none;
}
```

**Step 4: index.html**

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>BG3 模组管理器</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**Step 5: 提交**

```bash
git add src/App.tsx src/main.tsx src/index.css index.html
git commit -m "feat: App 根组件组装完成"
```

---

## Task 15: 构建配置与 Sidecar 集成

**Files:**

- Create: `src-tauri/build.rs`
- Modify: `src-tauri/tauri.conf.json`（补充 sidecar 权限）
- Modify: `src-tauri/capabilities/default.json`

**Step 1: 配置 Tauri capabilities（权限）**

```json
// src-tauri/capabilities/default.json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "BG3 模组管理器默认权限",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "shell:allow-execute",
    "shell:allow-spawn",
    "fs:default",
    "fs:allow-read-recursive",
    "fs:allow-write-recursive",
    "dialog:default",
    "dialog:allow-open",
    "store:default"
  ]
}
```

**Step 2: 添加 Sidecar 到 tauri.conf.json**

```json
{
  "bundle": {
    "active": true,
    "targets": "all",
    "externalBin": ["binaries/bg3mm-sidecar"],
    "icon": ["icons/icon.ico"]
  }
}
```

**Step 3: 构建脚本（package.json scripts）**

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "tauri": "tauri",
    "tauri:dev": "tauri dev",
    "tauri:build": "tauri build",
    "sidecar:build": "cd src-sidecar && dotnet publish -c Release -r win-x64 -o ../src-tauri/binaries/ && cd ..",
    "build:all": "npm run sidecar:build && npm run tauri:build"
  }
}
```

**Step 4: 完整构建验证**

```bash
# 先构建 sidecar
npm run sidecar:build

# 开发模式验证
npm run tauri:dev
```

**Step 5: 提交**

```bash
git add .
git commit -m "feat: 构建配置与 Sidecar 集成完成"
```

---

## Task 16: 最终整合与验证

**Step 1: 验证 Sidecar 通信**

启动应用后，在设置页面配置路径，点击"刷新"按钮，验证：

- Sidecar 进程正常启动
- `.pak` 文件被正确解析
- 模组列表正常显示

**Step 2: 验证核心功能**

- [ ] 模组列表加载（左右两列）
- [ ] 拖拽排序（已激活列表）
- [ ] 双击激活/停用模组
- [ ] 保存到 `modsettings.lsx`
- [ ] 配置文件切换
- [ ] 路径自动检测
- [ ] 设置持久化

**Step 3: 最终提交**

```bash
git add .
git commit -m "feat: BG3ModManager Tauri2 重构完成"
git tag v2.0.0
```

---

````

---

## 注意事项

1. **Sidecar 持久化进程**：当前 Task 3 的 sidecar 实现每次调用都启动新进程，性能较差。生产环境应改为持久化进程，通过 stdin/stdout 持续通信。

2. **LSLib 版本**：Sidecar 引用的是 `External/lslib` 子模块，构建前确保子模块已初始化：
   ```bash
   git submodule update --init --recursive
````

3. **Windows 专属**：注册表读取和部分路径逻辑仅适用于 Windows，与原项目一致。

4. **immer 中间件**：`zustand/middleware/immer` 需要额外安装：
   ```bash
   npm install immer
   ```

## Task 17: 前端功能增强（对标原版）

**对比原版 BG3ModManager 补全的功能：**

### 新增文件

- `src/components/common/ContextMenu.tsx` — 通用右键上下文菜单组件
- `src/components/layout/StatusBar.tsx` — 底部状态栏（模组数量统计）

### 修改文件

**ModItem.tsx**

- 新增 `index` prop 显示序号（#列）
- 新增 `onContextMenu` prop 支持右键菜单
- 列布局改为：序号 | 名称 | 版本 | 作者 | 更新时间

**SortableModItem.tsx**

- 透传 `index` 和 `onContextMenu` 到 ModItem

**ModList.tsx**

- 新增列头（#、名称、版本、作者、更新时间），支持点击排序
- 新增 `showOverrides` prop，将 `isForceLoaded` 模组分组显示在底部 Overrides 区域
- 新增 `onOpenFolder` prop
- 集成右键菜单（复制UUID、复制名称、在文件夹中显示）
- 搜索支持作者名过滤

**MainModView.tsx**

- 新增全部激活（`<<`）/ 全部停用（`>>`）按钮
- 新增键盘快捷键：Enter 激活/停用，Delete 停用，↑↓ 导航

**Toolbar.tsx**

- 新增导出加载顺序（JSON）按钮
- 新增导入加载顺序（JSON）按钮

**modStore.ts**

- 新增 `activateAll()` / `deactivateAll()` 方法

**App.tsx**

- 新增底部 `<StatusBar />` 组件

**capabilities/default.json**

- 新增 `clipboard-manager` 权限
- 新增 `dialog:allow-save` 权限

**Cargo.toml / package.json**

- 新增 `tauri-plugin-clipboard-manager`
- 新增 `@tauri-apps/plugin-clipboard-manager`
- 新增 `@tauri-apps/plugin-fs`
