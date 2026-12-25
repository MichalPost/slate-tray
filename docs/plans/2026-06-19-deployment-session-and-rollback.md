# Deployment Session And Rollback Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a product-grade deployment session loop so exporting to `modsettings.lsx` always creates a recoverable backup, records the last successful deployment, and allows the user to restore that known-good state quickly.

**Architecture:** Keep deployment state in persisted frontend settings because it is lightweight session metadata, while reusing existing Rust profile backup/restore commands for the actual filesystem-safe rollback. Add pure TypeScript helpers for deployment session records and keep UI wiring inside the toolbar/status surfaces that already own export and backup interactions.

**Tech Stack:** React, TypeScript, Zustand, Tauri 2, Rust profile commands, pnpm frontend tests

---

### Task 1: Define Deployment Session State

**Files:**

- Modify: `src/types/index.ts`
- Modify: `src/stores/settingsStore.ts`
- Modify: `src/lib/settingsMigration.ts`
- Test: `tests/settingsMigration.test.ts`

**Step 1: Write failing migration coverage**

Cover:

- old settings load with an empty deployment session by default
- saved deployment session fields survive migration

**Step 2: Run targeted frontend tests**

Run:

```bash
pnpm exec jiti tests/settingsMigration.test.ts
```

**Step 3: Add minimal persisted type**

Store:

- deployed profile path
- created backup path
- deployment timestamp
- exported mod count
- exported order name summary

### Task 2: Add Pure Deployment Session Helpers

**Files:**

- Create: `src/lib/deploymentSession.ts`
- Create: `tests/deploymentSession.test.ts`

**Step 1: Write failing helper tests**

Cover:

- success record creation
- rollback availability only when both profile and backup paths exist
- summary text stays readable

**Step 2: Run targeted test**

Run:

```bash
pnpm exec jiti tests/deploymentSession.test.ts
```

**Step 3: Implement minimal helper logic**

Helpers should:

- build a last deployment record
- expose whether one-click rollback is possible
- format a concise session summary for UI

### Task 3: Close Export And Rollback Workflow

**Files:**

- Modify: `src/components/layout/Toolbar.tsx`
- Modify: `src/components/layout/StatusBar.tsx`

**Step 1: Add export backup + deployment record flow**

Before writing:

- create a timestamped `modsettings.lsx` backup

After successful write:

- persist last deployment session
- refresh profile order
- surface the recorded deployment in status UI

**Step 2: Add one-click rollback**

Use the recorded backup path to:

- confirm rollback
- restore via existing Rust command
- reload current profile order
- refresh backup list
- update alerts/logs clearly

### Task 4: Verify Real Paths

**Files:**

- Read/verify only

**Step 1: Run frontend regression**

Run:

```bash
pnpm test:frontend
pnpm build
```

**Step 2: Summarize residual risks**

Document:

- rollback still depends on valid backup file presence
- cross-machine portability is not intended for the local deployment session metadata
