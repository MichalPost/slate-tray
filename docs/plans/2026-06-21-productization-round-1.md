# BG3 Productization Round 1 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Strengthen the first release-grade workflow slice so ordinary BG3 players can trust import, diagnosis, deployment, and recovery without reading source code.

**Architecture:** Keep the existing split between React/Zustand UI, pure TypeScript workflow logic, Tauri commands, and the .NET sidecar. Prioritize pure-function improvements and bounded UI integration so critical-path behavior becomes more reliable without destabilizing the app shell.

**Tech Stack:** React 19, Zustand, TypeScript, Tauri 2, Rust command bridge, .NET 8 sidecar, Node assert-based frontend tests.

---

## Current State Assessment

- The repo is already beyond prototype level: it builds, has frontend/Rust/.NET test lanes, and includes working flows for import, export, rollback, backup, startup diagnostics, load-order presets, and health checks.
- The biggest remaining gap is workflow closure, not missing scaffolding. Several features exist, but users still need stronger unified diagnosis, clearer blockers, and more trustworthy recovery semantics.
- The app already differentiates from the official manager in some places, but the next value jump comes from making advanced workflows safer and more legible: conflict analysis, auto-repair suggestions, deployment trust, and batch remediation.

## Gap List And Priority

1. **P0 - Actionable health diagnostics:** current health logic detects many issues, but it does not yet classify severity deeply enough or connect every major issue to a clear repair path.
2. **P0 - Recovery trust:** recent deployment metadata and restore guidance need stronger validation so rollback advice is safe and understandable across profiles and stale sessions.
3. **P1 - Workflow consistency after write operations:** import/export/restore flows should always reconcile UI state, snapshots, and persisted profile state.
4. **P1 - Release confidence:** keep critical-path tests green while deepening coverage for real-world messy mod folders.

## Task Package A: Mod Health And Conflict Diagnostics

**Goal:** Upgrade health analysis from issue listing to real player-facing diagnosis with clearer blockers, stronger duplicate classification, and more actionable auto-fix guidance.

**Files:**

- Modify: `src/lib/modHealth.ts`
- Modify: `src/components/common/ModHealthModal.tsx`
- Modify: `tests/modHealth.test.ts`

**Implementation approach:**

- Add richer health summary signals in pure logic first.
- Distinguish duplicate conditions that are merely noisy from ones that are deployment blockers.
- Improve action recommendations so users can tell whether to install dependencies, reorder, delete duplicates, or inspect compatibility/update data.
- Keep the modal contract lightweight and reuse existing selection/delete flows where possible.

**Validation:**

- `pnpm test:frontend`
- `pnpm build`

**Risks:**

- Over-tightening diagnostics could create alert fatigue; keep language concise and only escalate when an issue can realistically break deployment or restore confidence.

## Task Package B: Deployment Session And Recovery Trust

**Goal:** Make recent deployment identity, rollback availability, and recovery actions safer and more predictable.

**Files:**

- Modify: `src/lib/deploymentSession.ts`
- Modify: `src/lib/lastDeployedOrderStatus.ts`
- Modify: `src/lib/lastDeployedRecoveryActions.ts`
- Modify: `tests/deploymentSession.test.ts`

**Implementation approach:**

- Normalize path comparisons more defensively.
- Detect invalid or stale deployment sessions earlier.
- Align recommended recovery actions with what is actually safe for the selected profile.

**Validation:**

- targeted frontend tests
- `pnpm test:frontend`

**Risks:**

- Recovery logic is user-trust-sensitive; avoid broad UI rewrites and prefer narrowly tested pure logic.

## Round 1 Execution Strategy

1. Land Task Package A in the main thread with TDD.
2. Run Task Package B in parallel in a disjoint write scope.
3. Integrate, run frontend verification, then decide the next round based on the resulting stability and remaining gaps.
