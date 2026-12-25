# Official Gap Closure Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 对照官方 BG3 Mod Manager，补齐当前重写版中尚未实现或未形成闭环的官方功能，再在其上做重写版专属增强。

**Architecture:** 先以官方 README 与 `BG3ModManagerB` 源码交叉确认“官方功能基线”，再把当前 Tauri/React 重写版映射到相同功能面，优先补齐“设置里已有开关但无行为闭环”与“官方有明确入口、当前未提供”的缺口。每个缺口都先写最小失败测试或验证，再做最小实现，最后回归构建与命令面。

**Tech Stack:** Tauri 2、Rust、React、TypeScript、Zustand

---

### Task 1: 补齐应用更新检查闭环

**Files:**

- Modify: `src-tauri/src/commands/settings_commands.rs`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src/api/tauri-api.ts`
- Modify: `src/stores/uiStore.ts`
- Modify: `src/App.tsx`
- Modify: `src/components/layout/Toolbar.tsx`
- Create: `src/components/common/AppUpdateModal.tsx`

**Step 1: 写失败测试**

在 `src-tauri/src/commands/settings_commands.rs` 中新增 Update.xml 解析与版本比较测试。

**Step 2: 运行测试确认失败**

Run: `cargo test parses_update_manifest_and_detects_newer_version`
Expected: FAIL with missing parser/evaluator helpers

**Step 3: 写最小实现**

新增 `check_app_update` Tauri command、Update.xml 解析、版本比较与返回结构，接上前端 API 与帮助菜单/自动检查入口。

**Step 4: 运行测试确认通过**

Run: `cargo test parses_update_manifest_and_detects_newer_version`
Expected: PASS

**Step 5: 回归验证**

Run: `cargo test update_manifest_reports_no_update_for_same_version`
Expected: PASS

### Task 2: 补齐官方快捷入口缺口

**Files:**

- Modify: `src-tauri/src/services/registry.rs`
- Modify: `src-tauri/src/commands/settings_commands.rs`
- Modify: `src-tauri/src/lib.rs`
- Modify: `src/api/tauri-api.ts`
- Modify: `src/components/layout/Toolbar.tsx`
- Modify: `src/components/settings/PathSettings.tsx`
- Modify: `src/components/settings/GeneralSettings.tsx`

**Step 1: 对照官方实现确认目标**

以 `BG3ModManagerB/src/Core/Util/DivinityRegistryHelper.cs` 和 `README.md` 为准，确认 Steam Workshop / 相关目录快捷入口。

**Step 2: 写失败测试**

给 Rust registry/service 层增加 workshop 路径解析测试。

**Step 3: 写最小实现**

增加 `get_workshop_path` / `open_workshop_folder` 一类命令，并在前端加入入口。

**Step 4: 跑测试和手动验证**

Run: `cargo test workshop`
Expected: PASS

### Task 3: 盘点设置开关的行为闭环

**Files:**

- Modify: `src/components/settings/GeneralSettings.tsx`
- Modify: `src/components/settings/LaunchSettings.tsx`
- Modify: `src-tauri/src/commands/mod_commands.rs`
- Modify: `src/stores/settingsStore.ts`

**Step 1: 对照官方设置语义**

核对 `CheckForUpdates`、`Launcher - Disable Telemetry`、`Launcher - Disable Warnings`、`Story Log` 等官方行为。

**Step 2: 区分真缺口和已持久化配置**

如果某个设置只应保存供外部启动器/配置导出使用，则补文案；如果应有运行时行为，则补实现。

**Step 3: 为每个被补齐的行为加验证**

优先用现有 Rust 单测；前端文案/状态改动则至少跑 `pnpm build`。

### Task 4: 官方之外增强

**Files:**

- Modify: `src/components/updates/UpdatesView.tsx`
- Modify: `src/components/layout/Toolbar.tsx`
- Modify: `src/components/common/*.tsx`
- Test: `tests/*.test.ts`

**Step 1: 基于当前重写版优势选增强**

优先考虑与官方不冲突、且能放大现有 Tauri/React 优势的功能，例如更好的更新摘要、批量来源修复、诊断导出等。

**Step 2: 先写最小失败验证**

新增 TS 单测或 Rust 单测，覆盖增强行为。

**Step 3: 实现并回归**

Run: `pnpm build`
Run: `cargo test`
