LaughingLeader's Baldur's Gate 3 Mod Manager
=======

A mod manager for [Baldur's Gate 3](https://store.steampowered.com/app/1086940/Baldurs_Gate_3/).

**This is the only official source for the BG3 Mod Manager.** There is no "official website" beyond this repository.

# Setup

1. Run the game once if you have not already, so the profile and mods folders are created.
2. Install [.NET 8 Desktop Runtime](https://dotnet.microsoft.com/en-us/download/dotnet/thank-you/runtime-desktop-8.0.15-windows-x64-installer) and the [latest Visual C++ redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe).
3. Download the latest release: [BG3ModManager_Latest.zip](https://github.com/LaughingLeader/BG3ModManager/releases/latest/download/BG3ModManager_Latest.zip).
4. Extract the app to a non-protected folder. Do not run it from `Program Files`.
5. Start `BG3ModManager.exe`. The game paths should auto-detect.
6. If auto-detect fails, set the paths manually in `Settings -> Preferences`, click `Save`, then click `Refresh`.
7. Organize your active mods for profile `Public`, then click `Export Load Order to Game` to update the `modsettings.lsx` file the game reads.

![Preferences Window](/Screenshots/PreferencesWindow_GameDataPath.png?raw=true 'Making sure the Game Data Path is set.')
[![Exporting Load Orders](https://i.imgur.com/m9IBQrj.png)](https://i.imgur.com/m9IBQrj.png)

# Important Tips

- Do not put subfolders inside `%LOCALAPPDATA%\\Larian Studios\\Baldur's Gate 3\\Mods`. The game may reset `modsettings.lsx`.
- Ensure `Game Data Path` points at the folder containing `Gustav.pak` and the other game `.pak` files.
- Ensure a campaign is selected before exporting. The game needs a campaign written to `modsettings.lsx`.
- If `modsettings.lsx` keeps getting reset in game, one or more installed mods are likely failing and the game is clearing the load order.

# Current Features

- Drag-and-drop load order editing, including multi-select reordering.
- Load order import/export in JSON and text-friendly formats.
- Load order preset catalog with favorites, notes, recent-use grouping, and search.
- Zip export for sharing a playthrough's active mods, including editor mods.
- Import load orders from save files.
- Recovery Center for rollback, `modsettings.lsx` backups, and recent load order snapshots.
- Filters for name and metadata such as author or tag.
- Quick links to game folders, workshop folders, logs, and related paths.
- Faster startup and refresh flow: mod scanning now begins without waiting for the full startup diagnostics pass, and refresh reuses more parallel work.
- Dark and light theme support.

## Recovery Workflow

When something goes wrong after an import, profile switch, or export, open the Recovery Center from the export dropdown or the `Tools` menu.

Use each recovery level for a different scope:

- `Rollback Last Deployment`: restores the automatic backup created right before the most recent `Export Load Order to Game`. Use this when the game is reading a bad `modsettings.lsx`, but your current UI order is otherwise correct.
- `modsettings Backups`: restores an older backup for the current profile. Use this when you need to go back further than the last deployment or compare several known-good profile states.
- `Load Order Snapshots`: restores the recent in-app order state captured before imports, load order switches, and profile switches. Use this to quickly undo a bad import or accidental reorder before writing anything back to the game.

## Load Order Presets

Open the load order selector in the toolbar to manage saved presets for different campaigns or party setups.

Useful preset actions:

- `Star`: pins a preset into the favorites section so your main playthroughs stay at the top.
- `Note`: saves a short reminder like the campaign, patch target, or co-op host.
- `Compare`: shows what changed between the current active order and a saved preset, then lets you select the affected mods directly.
- `Apply to Current Profile`: loads the preset into the UI and immediately offers the write-back path for the profile the game actually reads.

The preset catalog also groups recently used orders and supports quick search by preset name, note text, or mod count.

## Features for Mod Authors

- Extract selected mods for inspection or learning.
- Copy a mod UUID or folder name from the context menu.
- Display custom tags from `meta.lsx`.
- Generate packed version numbers from the `Tools` menu.

[![Custom Tags](https://i.imgur.com/bxkVqssl.jpg)](https://i.imgur.com/bxkVqss.png)

# Building From Source

## Toolchain

This repository currently contains three moving parts:

- `src/`: React + Vite frontend
- `src-tauri/`: Tauri desktop shell
- `src-sidecar/`: .NET 8 Windows sidecar used for BG3-specific file parsing and writing

Install:

- Node.js 20 or newer
- `pnpm`
- Rust toolchain for Tauri
- .NET 8 SDK

## Local Development

1. Install JavaScript dependencies with `pnpm install`.
2. Run frontend tests with `pnpm test:frontend`.
3. Run sidecar tests with `pnpm test:sidecar`.
4. Run Tauri tests with `pnpm test:tauri`.
5. Launch the desktop app with `pnpm tauri:dev`.

Useful scripts:

- `pnpm build`: type-check and build the frontend
- `pnpm sidecar:build`: build the .NET sidecar
- `pnpm tauri:build`: build the desktop app
- `pnpm test`: run the frontend, sidecar, Tauri, and sidecar smoke test pipeline
- `pnpm verify:release`: run the release verification pipeline without packaging

## Release Verification

Before cutting a release, run the local release verification chain:

```powershell
pnpm verify:release
```

This verifies:

- frontend tests
- sidecar tests
- Tauri Rust tests
- sidecar smoke boot and JSON response path

If you also want to verify desktop packaging output, run:

```powershell
node .\scripts\verify-release.mjs --with-build
```

The `--with-build` mode also confirms that `src-tauri/target/release/bundle` is created and contains packaged artifacts, not just that the build command exited successfully.

## Release Packaging

`BuildRelease.py` packages the contents of `bin/Publish` into both a versioned archive and `BG3ModManager_Latest.zip`.

Example:

```powershell
python .\BuildRelease.py 2.0.0
```

What the script does:

- optionally waits a few seconds for an external publish step to finish
- removes transient `Data`, `Orders`, and `_Logs` folders from `bin/Publish`
- creates `BG3ModManager_v<version>.zip`
- copies that archive to `BG3ModManager_Latest.zip`

You can inspect options with:

```powershell
python .\BuildRelease.py --help
```

## Dependency Version Policy

To keep builds reproducible, `package.json` should not use `latest`.

Current policy:

- runtime and dev dependencies use explicit semver ranges
- `pnpm-lock.yaml` is the source of truth for the exact resolved versions used in CI and release builds
- dependency upgrades should be intentional: update `package.json`, refresh `pnpm-lock.yaml`, and run the relevant test scripts before merging

## External Libraries

- [lslib](https://github.com/Norbyte/lslib)

# Notes

- Mod projects in the Data folder are highlighted in green and can be used like regular mods.
- New profiles must be created in game at least once so the user folders exist.
- Hovering a mod shows its description and dependencies. Red dependencies are missing.

# Links

- [Latest Release](https://github.com/LaughingLeader/BG3ModManager/releases/latest)
- [Changelog](https://github.com/LaughingLeader/BG3ModManager/wiki/Changelog)
- [Leader's Lair Discord](https://discord.gg/j5gp6MD)

# Support

If you would like to support the project, you can tip here:

[![Tip Me a Coffee](https://i.imgur.com/NkmwXff.png)](https://ko-fi.com/LaughingLeader)

# Credits

- Thanks to [Norbyte](https://github.com/Norbyte) for creating [LSLib](https://github.com/Norbyte/lslib), which powers many package and save parsing features.
- [Baldur's Gate 3](https://store.steampowered.com/app/1086940/Baldurs_Gate_3/), by [Larian Studios](http://larian.com/).
