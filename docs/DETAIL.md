# Session cleanup

Stored DeepSeek Harness Sessions stay on disk after their conversation ends. This bundle adds a **Session cleanup** panel to the sidebar that lists those Sessions, groups them by workspace, filters them with combinable rules, and deletes the selected ones in one batch.

## What the panel does

- **Workspace scope.** Choose one workspace or all workspaces. Rows show the workspace title, the last activity time, message count, highest context size, and the log size on disk. Directories that are not registered workspaces are still selectable: they get their own entry labelled `未分组 · <folder>` (and the card reports how many such folders and Sessions exist).
- **List controls.** The table has three independent controls that only change what is displayed:
  - **filter chips** — `规则命中 / 置顶 / 定时任务 / 空白 / 使用中 / 未分组`, multi-select and intersected, plus `全部` to clear them. They combine with the search box (title, path, workspace title);
  - **grouping** — none, by workspace (each cwd is a group, unregistered ones are `未分组 · <folder>`), or by status (in use → pinned → scheduled → blank → other);
  - **sorting** — last activity, created, size, messages, context, or title, with a direction toggle.

  None of the three change the rule result: hits are still computed over the workspace scope plus the search box. Select-all and invert act on the rows that survive the filters. Clicking a row's workspace name is a shortcut for switching the workspace dropdown to that cwd.
- **Single-row delete.** Each row carries a delete button that opens the same confirmation sheet for that one Session; it shares the per-row execution and failure reporting with the batch path.
- **Rules.** Up to four rules can be enabled at once:
  - older than *N* days of inactivity;
  - keep only the newest *N* sessions (the rest match);
  - context larger than *N* tokens;
  - blank sessions only (never prompted).
- **Combine mode.** `Match any rule` selects the union of the enabled rules, `Match every rule` selects their intersection. Matches are pre-checked, and every row can still be checked or unchecked by hand, so the final deletion set is a real multi-selection. Rule hits keep driving the selection while the statistics stream in; a manual check, uncheck, select-all, invert, or clear switches to manual selection until a rule or the workspace scope changes again.
- **Batch delete.** A bar at the bottom of the panel shows the selected count and total size; the confirmation lists the first rows, names how many of them are in use, and warns that the action cannot be undone. Deletion runs one Session at a time, reports per-Session failures, and the table and totals update as it goes.

Rule settings, the chosen workspace, and the combine mode are remembered in the browser (`localStorage`).

## Interface

One stylesheet, no external assets, no icon files: the panel is drawn with the Harness design tokens plus a few local variables.

- **Layout.** Eyebrow / large title / one-line description, then four glass cards (workspace, rules, schedule, sessions). Cards use `backdrop-filter`, a hairline border, a soft ambient shadow, and a 20 px radius; the page carries two very light radial washes that give the surface depth without a background image.
- **Controls.** Rules are iOS-style switches with the value in a fixed column so the four numbers line up; combine mode and schedule mode are segmented controls with a sliding thumb; the selection checkbox is a custom box whose tick scales in; every input is a rounded pill that grows its focus ring instead of an outline.
- **List.** Hairline separators, hover tint, and a selected row that gets an accent bar plus a tinted background. Filter chips are pills with an accent-tinted on state; group headers are short, letter-spaced rows carrying the group's count and size; the per-row delete button sits at the far right and darkens on hover. The selected-session bar floats above the page as a glass pill and springs up when the first row is checked.
- **Feedback.** Confirmation is a blurred-backdrop sheet; operation results are a top-center toast that slides in and dismisses itself after seven seconds (errors stay until dismissed); the delete progress bar shimmers while it runs.
- **Motion.** Card entrance (staggered), switch thumb, segmented thumb, checkbox pop, float bar, sheet, toast, hover lift, and button press all animate with one easing curve. `prefers-reduced-motion: reduce` turns every animation and transition off.

## Protected sessions

Two kinds of Session outlive a rule match by default:

- **pinned** — ids in `workspaceRegistry.pinnedSessionIds`, the registry-global pin set the sidebar reorders;
- **scheduled** — Session ids a Schedule task mentions: its `target.sessionId`, its `involvedSessionIds`, or the target of its last delivery. The `schedule` service is optional; without it nothing is marked scheduled.

`settings.include.pinned` and `settings.include.scheduled` default to `false`, so both kinds are dropped before the rules run, not after: a kept Session neither matches an age/blank/context rule nor consumes one of the "keep the newest N" slots. Ticking a toggle admits that kind again, in the panel and in scheduled passes alike, because both read the same stored settings.

The scan reports the two flags per row, which the table renders as `置顶` / `定时` badges.

## Scheduled cleanup

The panel offers an optional schedule that runs the same scope and rules without a browser:

- **every N days at HH:MM** — anchored to the day the schedule was armed, so `every 2 days at 03:30` stays at 03:30;
- **every N hours** — anchored to the moment it was armed (or to the last fired slot).

The Host stores the timing together with the current workspace/rules in `~/.dsh/storages/dsh-session-cleaner/schedule.json` (`DSH_HOME` is honoured), checks it every 20 seconds, and runs one pass when a slot has passed. Editing rules or scope in the panel updates the stored rules without resetting the cadence; changing the timing re-arms it from that moment. The panel shows the next run and the summary of the last one (deleted, failed, freed).

A pass behaves exactly like a manual batch:

- it scans the stored corpus, applies the stored scope and rules, and deletes only Sessions that are not live;
- live Sessions are counted as skipped instead of failing the pass;
- a failed delete is counted, and the pass continues;
- the run is recorded in `lastRun`, and the schedule advances to the next slot.

After a long pause (Host closed, machine asleep) only one catch-up pass runs for the newest missed slot, so a week of downtime does not replay a week of deletions. A pass can be in flight only once at a time; the interval never overlaps two runs.

## Safety rules

- A Session that is still open in the running Harness is refused (it is labeled 使用中 / In use). Restart the Harness and rescan to release it; a Session running a turn is refused until the turn stops. The confirmation dialog names how many selected rows are in use.
- Only the artifact path the persistence backend reports is touched, and only when its directory contains nothing but `session.lock` and `*.jsonl` / `*.jsonl.zstd` logs.
- The Session is detached from its Workspace record after the log is gone; a stale workspace account is pruned by the registry on its next mutation.
- There is no undo. The log file is removed from disk.

## How it reads data

The scan lists stored Session headers plus the title hints the Session list already maintains, and reports file sizes from persistence metadata. Context size is the largest `inputTokens + outputTokens` a step actually reported, read from the Session log on the Host; the panel fills that column in a second pass, so the table appears before the statistics finish.

## Limitations

- Deletion is out-of-band storage maintenance: the persistence seam has no retention API, so this bundle removes the backend's own per-Session artifact directory directly.
- The sidebar's session list keeps a deleted Session's row until the page reloads; the panel itself drops the row immediately.
- Statistics are cached per Session revision; a Session that keeps running shows the values of the last scan.
- Archived or pinned Session ids may linger in the workspace registry state until the registry next mutates; they no longer resolve to a Session.
- The panel is available in the Web GUI (including Desktop). It does not add agent tools.

## Verification

`test/host-smoke.mjs` drives the Host route against temporary directories: scan, statistics, live refusal, stray-file refusal, two delete shapes (`session.v4.jsonl.zstd` and the older `session.jsonl.zstd`), the schedule surface — defaults, `configure` round-trip, clamping, the stored document, and the slot math for both modes — and the protection filter, exercised through real scheduled passes (kept by default, admitted by each toggle). `test/client-render.cjs` registers the browser bundle against a stand-in React and renders the empty table, the populated table, a pinned/scheduled pair that the rules must skip, and the list controls: workspace grouping (including an unregistered cwd), the blank chip, and both sort directions.

The deletion path was exercised on temporary storage, not on this installation's own Sessions, so a first real deletion is worth watching: the row disappears, the total shrinks, and the confirmation reports any Session that is refused.

The scheduled pass was observed live: a schedule armed for one minute ahead fired within one interval, recorded `lastRun` (`scanned: 18, matched: 0, deleted: 0`), and advanced the next run to the following day; the stored document survived a Host restart. A scheduled pass that actually deletes has not been run against the real corpus — the first one should be watched the same way a manual batch is.