# BG3模组管理器 v3.0 (Tauri 2 + Rust Edition 2024 + React 19 + .NET 8 Sidecar)

专为《博德之门 3》（Patch 7 / Patch 8 最新架构）深度打造的现代化桌面模组编排、冲突诊断、一键排序与自动化恢复平台。

## 一、GitHub Actions 云端一键编译 Windows 安装包 (`.exe` & `.msi`)

仓库已内置开箱即用的 `.github/workflows/ci.yml` 与 `.github/workflows/release-windows.yml` 全自动编译打包流水线，**无需配置任何 Secrets 即可直接构建**：

1. **方式 A：网页端一键手动构建下载（最快）**
   - 将本工程推送到您的 GitHub 仓库。
   - 打开仓库顶部 **Actions** 页签 → 点击左侧 **Build & Release Windows Installers** → 点击右侧 **Run workflow**。
   - 等待约 4–6 分钟编译完成后，在本次运行页面底部的 **Artifacts** 区域直接下载 `BG3ModManager-Windows-x64-Installers.zip`，内含：
     - `BG3模组管理器_3.0.0_x64-setup.exe`（NSIS 简体中文/英文向导安装包，已内嵌 `.NET 8` 自包含运行时、`LSLibNative`、`Ijwhost` 与 `SharpCompress` 多格式解包引擎，玩家电脑无需额外安装 `.NET` 运行库）
     - `BG3模组管理器_3.0.0_x64_zh-CN.msi`（WiX 简体中文标准 MSI 安装包）
2. **方式 B：推送 `v*` 标签自动发布 GitHub Release**
   ```bash
   git tag v3.0.0
   git push origin v3.0.0
   ```
   GitHub Actions 将自动编译并将 `.exe` 与 `.msi` 安装包挂载到仓库的 **Releases** 页面。
3. **可选进阶：启用应用内在线签名自动更新**
   - 若后续希望启用 Tauri Updater 在线签名静默更新，只需在本地运行 `bunx tauri signer generate -w ~/.tauri/bg3mm.key`，然后将私钥、密码和公钥分别填入仓库 **Settings → Secrets and variables → Actions** 中的 `TAURI_SIGNING_PRIVATE_KEY`、`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 与 `TAURI_UPDATER_PUBKEY`；工作流会自动感知并切换至 `src-tauri/tauri.updater.conf.json` 签名发布模式。

## 二、v3.0 核心架构与第三方库矩阵

- **桌面容器与后端**：Tauri `~2.12.5` (`tray-icon` 系统托盘) + Rust `Edition 2024` + `tokio 1.54.1` + `reqwest 0.12` (`rustls-tls` 流式下载) + `zip 9` + `sysinfo 0.40` (进程内 `bg3.exe` 锁检测) + `notify 8.2` (`Mods/` 目录实时防抖监控) + `sha2` / `hex` + 纯 Rust Windows PE `VS_FIXEDFILEINFO` 解析器 + `tauri-plugin-deep-link` (`nxm://` 一键直装)。
- **Larian 原生数据侧车**：C# `.NET 8` (`SelfContained=true`, `PublishSingleFile=false` 保护 `LSLibNative.dll` C++/CLI IJW 混合程序集) + `LSLib` (`.pak` / `.lsx` / `.lsv` 读写与虚拟路径冲突扫描) + `SharpCompress 0.39.0` (`.7z` LZMA2/BCJ2、`.rar` RAR4/RAR5、`.zip`、`.tar.gz` 原生解压与 `info.json` 预检)。
- **前端工程与交互生态**：React `19.3.1` + TypeScript `~6.0.3` + Vite `8.4.5` + Bun (`bun:test`) + Tailwind CSS `4.3.5` + `shadcn/ui 4.24.1` (统一 `radix-ui 1.9.1`) + `@tanstack/react-virtual` (2000+ 模组 60fps 虚拟拖拽列表) + `react-resizable-panels v4` (双栏与底部详情无级分栏) + `cmdk` (`Ctrl+K` 全局命令面板) + `sonner` (通知栈) + `fuse.js` (容错模糊搜索) + `semver` (语义版本比对) + Geist Sans/Mono 可变字体。

## 三、本地开发指令

```bash
# 安装依赖
bun install

# 运行 61 套原生 Bun 单元测试
bun test ./src

# 编译并冒烟测试 C# .NET 8 侧车 (Windows x64)
bun run sidecar:build
bun run sidecar:smoke

# 启动 Tauri 桌面开发模式
bun run tauri:dev

# 本地打包 Windows 安装包 (.exe + .msi)
bun run tauri:build
```
