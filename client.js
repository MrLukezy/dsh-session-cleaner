/**
 * Browser half of `dsh-session-cleaner`: the sidebar entry and the global
 * panel that scans stored Sessions, applies cleanup rules, and deletes the
 * selected ones.
 *
 * The panel talks to its Host half over the authenticated exact route
 * `api/session-cleanup`. Requests are document-relative so a deployment prefix
 * or the Desktop scheme keeps working; the browser session cookie travels with
 * the same-origin request and the Host's Connection service checks it.
 */

window.__ModuleLoader__.load({
  id: 'dsh-session-cleaner',
  factory(require) {
    const React = require('react')
    const { useEffect, useMemo, useRef, useState } = React
    const h = React.createElement

    const PANEL_ID = 'session-cleanup'
    const NS = 'sessionCleaner'
    const API = 'api/session-cleanup'
    const SETTINGS_KEY = 'dsh.session-cleaner.settings.v1'
    const METRICS_CHUNK = 40
    const DAY_MS = 86_400_000

    const zh = {
      panel: '会话清理',
      title: '会话清理',
      subtitle: '按工作区和规则批量删除本地存储的会话。删除会移除该会话的日志文件，无法撤销。',
      refresh: '重新扫描',
      scanning: '正在读取会话列表…',
      scanFailed: '读取会话列表失败',
      workspace: '工作区',
      allWorkspaces: '全部工作区',
      noWorkspace: '未关联工作区',
      rules: '筛选规则',
      rulesHint: '启用的规则按合并方式组合，命中结果会自动勾选；你仍可以逐条勾选或取消。',
      ruleAgePrefix: '超过',
      ruleAgeSuffix: '天未活动',
      ruleKeepPrefix: '只保留最近',
      ruleKeepSuffix: '条（按最后活动时间）',
      ruleContextPrefix: '上下文超过',
      ruleContextSuffix: 'tokens',
      ruleBlank: '仅空白会话（从未对话）',
      combine: '合并方式',
      combineAny: '满足任一规则',
      combineAll: '同时满足所有规则',
      hitCount: '规则命中 {count} 条',
      noRule: '尚未启用任何规则',
      search: '搜索标题或工作区',
      selectAll: '全选',
      invert: '反选',
      clear: '清空',
      selected: '已选 {count} 条',
      selectedSize: '约 {size}',
      deleteSelected: '删除所选',
      deleteOne: '删除这一条',
      confirmOne: '确认删除这条会话',
      ungrouped: '未分组',
      ungroupedHint: '未分组 {dirs} 个目录 · {sessions} 条',
      groupAll: '全部',
      groupBy: '分组',
      groupNone: '不分组',
      groupWorkspace: '按工作区',
      groupStatus: '按状态',
      sortBy: '排序',
      sortUpdated: '最后活动',
      sortCreated: '创建时间',
      sortSize: '大小',
      sortMessages: '消息数',
      sortContext: '上下文',
      sortTitle: '标题',
      sortAsc: '升序',
      sortDesc: '降序',
      filterBy: '筛选',
      filterHit: '规则命中',
      filterPinned: '置顶',
      filterScheduled: '定时任务',
      filterBlank: '空白',
      filterLive: '使用中',
      filterUngrouped: '未分组',
      showing: '显示 {shown} / 共 {total} 条',
      groupCount: '{count} 条 · {size}',
      deleting: '正在删除 {done} / {total}…',
      emptyAll: '当前范围内没有已存储的会话。',
      emptyFiltered: '没有匹配搜索条件的会话。',
      colSession: '会话',
      colWorkspace: '工作区',
      colUpdated: '最后活动',
      colMessages: '消息',
      colContext: '上下文',
      colSize: '大小',
      colStatus: '状态',
      badgeRunning: '运行中',
      badgeLive: '使用中',
      badgeBlank: '空白',
      badgeSubagent: '子代理',
      badgeForked: '分叉',
      badgePinned: '置顶',
      badgeScheduled: '定时',
      protectLabel: '额外清理',
      protectCount: '置顶 {pinned} 条 · 定时任务 {scheduled} 条',
      protectHint: '默认保留，勾选后才会被规则清理。',
      protectPinned: '置顶的会话',
      protectScheduled: '定时任务的会话',
      metricsLoading: '正在统计上下文…',
      metricsIdle: '上下文统计未完成',
      noTitle: '未命名会话',
      loading: '加载中…',
      confirmTitle: '确认删除 {count} 条会话',
      confirmBody: '这些会话的本地日志将被永久删除，无法恢复。仍在使用的会话会被跳过。',
      confirmTotal: '合计约 {size}',
      confirmInUse: '其中 {count} 条正在使用中，会被跳过',
      cancel: '取消',
      confirm: '确认删除',
      deleted: '已删除 {count} 条会话，释放 {size}',
      deletedPartial: '删除完成：成功 {ok} 条，失败 {failed} 条',
      dismiss: '知道了',
      irreversible: '此操作不可撤销',
      failedTitle: '失败原因',
      metricsPending: '上下文规则需要先完成统计',
      eyebrow: '会话存储 · 批量清理',
      sessionCount: '共 {count} 条会话',
      scheduleModeDays: '按天',
      scheduleModeHours: '按小时',
      scheduleTitle: '定时清理',
      scheduleHint: '按当前工作区与规则，在后台自动执行一次同样的清理。',
      scheduleEnable: '启用定时清理',
      scheduleEvery: '每隔',
      scheduleDaysUnit: '天',
      scheduleAt: '',
      scheduleHoursUnit: '小时',
      scheduleDaysAria: '间隔天数',
      scheduleHoursAria: '间隔小时数',
      scheduleClockAria: '执行时间',
      scheduleNext: '下次执行 {when}（{in}）',
      scheduleNextNone: '定时清理未启用',
      scheduleNever: '还没有执行过',
      scheduleLast: '上次执行 {when} · {summary}',
      scheduleLastSummary: '删除 {deleted} 条，失败 {failed} 条，释放 {size}',
      scheduleLastError: '出错：{error}',
      scheduleInMinutes: '约 {count} 分钟后',
      scheduleInHours: '约 {count} 小时后',
      scheduleInDays: '约 {count} 天后',
      scheduleSoon: '不到 1 分钟后',
    }

    const en = {
      panel: 'Session cleanup',
      title: 'Session cleanup',
      subtitle: 'Delete stored sessions in bulk by workspace and rules. Deletion removes the session log from disk and cannot be undone.',
      refresh: 'Rescan',
      scanning: 'Reading sessions…',
      scanFailed: 'Could not read the session list',
      workspace: 'Workspace',
      allWorkspaces: 'All workspaces',
      noWorkspace: 'No workspace',
      rules: 'Rules',
      rulesHint: 'Enabled rules combine with the selected mode and pre-check the matches; you can still adjust each row.',
      ruleAgePrefix: 'Older than',
      ruleAgeSuffix: 'days of inactivity',
      ruleKeepPrefix: 'Keep only the newest',
      ruleKeepSuffix: 'sessions (by last activity)',
      ruleContextPrefix: 'Context over',
      ruleContextSuffix: 'tokens',
      ruleBlank: 'Blank sessions only (never prompted)',
      combine: 'Combine',
      combineAny: 'Match any rule',
      combineAll: 'Match every rule',
      hitCount: '{count} matched',
      noRule: 'No rule enabled',
      search: 'Filter by title or workspace',
      selectAll: 'Select all',
      invert: 'Invert',
      clear: 'Clear',
      selected: '{count} selected',
      selectedSize: 'about {size}',
      deleteSelected: 'Delete selected',
      deleteOne: 'Delete this session',
      confirmOne: 'Delete this session?',
      ungrouped: 'Ungrouped',
      ungroupedHint: '{dirs} ungrouped folders · {sessions} sessions',
      groupAll: 'All',
      groupBy: 'Group',
      groupNone: 'No grouping',
      groupWorkspace: 'By workspace',
      groupStatus: 'By status',
      sortBy: 'Sort',
      sortUpdated: 'Last activity',
      sortCreated: 'Created',
      sortSize: 'Size',
      sortMessages: 'Messages',
      sortContext: 'Context',
      sortTitle: 'Title',
      sortAsc: 'Ascending',
      sortDesc: 'Descending',
      filterBy: 'Filter',
      filterHit: 'Rule hit',
      filterPinned: 'Pinned',
      filterScheduled: 'Scheduled',
      filterBlank: 'Blank',
      filterLive: 'In use',
      filterUngrouped: 'Ungrouped',
      showing: 'Showing {shown} of {total}',
      groupCount: '{count} · {size}',
      deleting: 'Deleting {done} / {total}…',
      emptyAll: 'No stored sessions in this range.',
      emptyFiltered: 'No session matches the search.',
      colSession: 'Session',
      colWorkspace: 'Workspace',
      colUpdated: 'Last activity',
      colMessages: 'Messages',
      colContext: 'Context',
      colSize: 'Size',
      colStatus: 'Status',
      badgeRunning: 'Running',
      badgeLive: 'In use',
      badgeBlank: 'Blank',
      badgeSubagent: 'Subagent',
      badgeForked: 'Forked',
      badgePinned: 'Pinned',
      badgeScheduled: 'Scheduled',
      protectLabel: 'Also clean',
      protectCount: '{pinned} pinned · {scheduled} scheduled',
      protectHint: 'Kept by default; tick one to let the rules clean it.',
      protectPinned: 'Pinned sessions',
      protectScheduled: 'Scheduled-task sessions',
      metricsLoading: 'Reading context statistics…',
      metricsIdle: 'Context statistics incomplete',
      noTitle: 'Untitled session',
      loading: 'Loading…',
      confirmTitle: 'Delete {count} sessions?',
      confirmBody: 'Their local logs are removed permanently. Sessions still in use are skipped.',
      confirmTotal: 'about {size} in total',
      confirmInUse: '{count} of them are in use and will be skipped',
      cancel: 'Cancel',
      confirm: 'Delete',
      deleted: 'Deleted {count} sessions, freed {size}',
      deletedPartial: 'Finished: {ok} deleted, {failed} failed',
      dismiss: 'Dismiss',
      irreversible: 'This cannot be undone',
      failedTitle: 'Reasons',
      metricsPending: 'The context rule needs the statistics to finish first',
      eyebrow: 'Session storage',
      sessionCount: '{count} sessions',
      scheduleModeDays: 'Days',
      scheduleModeHours: 'Hours',
      scheduleTitle: 'Scheduled cleanup',
      scheduleHint: 'Run the same cleanup in the background with the workspace and rules above.',
      scheduleEnable: 'Enable scheduled cleanup',
      scheduleEvery: 'Every',
      scheduleDaysUnit: 'days at',
      scheduleAt: '',
      scheduleHoursUnit: 'hours',
      scheduleDaysAria: 'Days between runs',
      scheduleHoursAria: 'Hours between runs',
      scheduleClockAria: 'Time of day',
      scheduleNext: 'Next run {when} ({in})',
      scheduleNextNone: 'Scheduled cleanup is off',
      scheduleNever: 'No run yet',
      scheduleLast: 'Last run {when} · {summary}',
      scheduleLastSummary: '{deleted} deleted, {failed} failed, {size} freed',
      scheduleLastError: 'error: {error}',
      scheduleInMinutes: 'in about {count} min',
      scheduleInHours: 'in about {count} h',
      scheduleInDays: 'in about {count} d',
      scheduleSoon: 'in under a minute',
    }

    function bytes(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      if (value < 1024) return value + ' B'
      const units = ['KB', 'MB', 'GB', 'TB']
      let size = value / 1024
      let index = 0
      while (size >= 1024 && index < units.length - 1) { size /= 1024; index += 1 }
      return (size >= 100 ? size.toFixed(0) : size.toFixed(1)) + ' ' + units[index]
    }

    function count(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return String(value)
    }

    function tokens(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      if (value < 1000) return String(value)
      return (value / 1000).toFixed(value < 10_000 ? 1 : 0) + 'k'
    }

    function when(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      const date = new Date(value)
      const pad = (input) => String(input).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function age(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return ''
      const delta = Date.now() - value
      if (delta < 0) return ''
      const minutes = Math.floor(delta / 60_000)
      if (minutes < 60) return minutes + 'm'
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return hours + 'h'
      const days = Math.floor(hours / 24)
      if (days < 30) return days + 'd'
      const months = Math.floor(days / 30)
      if (months < 12) return months + 'mo'
      return Math.floor(months / 12) + 'y'
    }

    function basename(path) {
      if (typeof path !== 'string' || path.length === 0) return ''
      const parts = path.split(/[\\/]/).filter(Boolean)
      return parts.length > 0 ? parts[parts.length - 1] : path
    }

    const DEFAULT_SCHEDULE = { enabled: false, mode: 'days', days: 1, hour: 3, minute: 0, hours: 24 }

    function whole(value, minimum, maximum, fallback) {
      const parsed = Number.parseInt(String(value ?? ''), 10)
      if (!Number.isFinite(parsed)) return fallback
      return Math.min(maximum, Math.max(minimum, parsed))
    }

    function clock(hour, minute) {
      return String(whole(hour, 0, 23, 0)).padStart(2, '0') + ':' + String(whole(minute, 0, 59, 0)).padStart(2, '0')
    }

    /** Human-readable distance to a future instant. */
    function until(value, t) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return ''
      const delta = value - Date.now()
      if (delta <= 60_000) return t('scheduleSoon')
      const minutes = Math.round(delta / 60_000)
      if (minutes < 60) return t('scheduleInMinutes', { count: minutes })
      const hours = Math.round(minutes / 60)
      if (hours < 48) return t('scheduleInHours', { count: hours })
      return t('scheduleInDays', { count: Math.round(hours / 24) })
    }

    function runSummary(run, t) {
      if (run === null || typeof run !== 'object') return ''
      if (typeof run.error === 'string' && run.error.length > 0) return t('scheduleLastError', { error: run.error })
      return t('scheduleLastSummary', {
        deleted: typeof run.deleted === 'number' ? run.deleted : 0,
        failed: typeof run.failed === 'number' ? run.failed : 0,
        size: bytes(run.freedBytes),
      })
    }

    async function call(payload) {
      const response = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const body = await response.json()
      if (body === null || typeof body !== 'object' || body.ok !== true) {
        throw new Error(body !== null && typeof body === 'object' && typeof body.error === 'string' ? body.error : 'request failed')
      }
      return body.result
    }

    function defaultSettings() {
      return {
        scope: 'all',
        combine: 'any',
        include: { pinned: false, scheduled: false },
        rules: {
          age: { on: false, days: 30 },
          keep: { on: false, count: 20 },
          context: { on: false, tokens: 100_000 },
          blank: { on: false },
        },
      }
    }

    function loadSettings() {
      const base = defaultSettings()
      try {
        const raw = window.localStorage.getItem(SETTINGS_KEY)
        if (raw === null) return base
        const saved = JSON.parse(raw)
        if (saved === null || typeof saved !== 'object') return base
        return {
          scope: typeof saved.scope === 'string' ? saved.scope : base.scope,
          combine: saved.combine === 'all' ? 'all' : 'any',
          include: {
            pinned: saved.include?.pinned === true,
            scheduled: saved.include?.scheduled === true,
          },
          rules: {
            age: { on: Boolean(saved.rules?.age?.on), days: clamp(saved.rules?.age?.days, 30, 1, 3650) },
            keep: { on: Boolean(saved.rules?.keep?.on), count: clamp(saved.rules?.keep?.count, 20, 1, 100_000) },
            context: { on: Boolean(saved.rules?.context?.on), tokens: clamp(saved.rules?.context?.tokens, 100_000, 1000, 10_000_000) },
            blank: { on: Boolean(saved.rules?.blank?.on) },
          },
        }
      } catch {
        return base
      }
    }

    function clamp(value, fallback, min, max) {
      const numeric = Number(value)
      if (!Number.isFinite(numeric)) return fallback
      return Math.min(max, Math.max(min, Math.floor(numeric)))
    }

    const CSS = `
/* ── canvas ─────────────────────────────────────────────────────────── */
.sc-page {
  --sc-accent: #0a84ff; --sc-accent-2: #5ac8fa; --sc-danger: #ff3b30;
  --sc-ink: var(--dsw-alias-label-primary); --sc-ink-2: var(--dsw-alias-label-secondary);
  --sc-ink-3: var(--dsw-alias-label-tertiary);
  --sc-hair: color-mix(in srgb, var(--dsw-alias-border-l1) 72%, transparent);
  --sc-ease: cubic-bezier(.22, 1, .36, 1);
  position: relative; box-sizing: border-box; height: 100%; min-height: 0;
  display: flex; flex-direction: column; color: var(--sc-ink);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
}
.sc-page::before {
  content: ''; position: absolute; inset: -12% -6% auto -6%; height: 460px; z-index: 0; pointer-events: none;
  background:
    radial-gradient(44% 62% at 16% 0%, color-mix(in srgb, var(--sc-accent) 13%, transparent), transparent 72%),
    radial-gradient(38% 58% at 84% 2%, color-mix(in srgb, var(--sc-accent-2) 15%, transparent), transparent 74%);
  filter: blur(8px); opacity: 1;
}
.sc-scroll { position: relative; z-index: 1; flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 34px 34px 132px; }
.sc-inner { max-width: 1060px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }

/* ── header ─────────────────────────────────────────────────────────── */
.sc-head { display: flex; align-items: flex-end; gap: 18px; padding: 0 2px 6px; animation: sc-rise .55s var(--sc-ease) both; }
.sc-head-text { min-width: 0; }
.sc-eyebrow { font-size: 10.5px; font-weight: 650; letter-spacing: .16em; text-transform: uppercase; color: var(--sc-ink-3); }
.sc-title { margin: 7px 0 0; font-size: 30px; line-height: 1.12; font-weight: 650; letter-spacing: -.022em; }
.sc-sub { margin: 10px 0 0; max-width: 620px; font-size: 13.5px; line-height: 1.68; color: var(--sc-ink-2); }
.sc-head-actions { margin-left: auto; display: flex; gap: 10px; align-items: center; flex: 0 0 auto; }

/* ── buttons ────────────────────────────────────────────────────────── */
.sc-btn {
  display: inline-flex; align-items: center; gap: 7px; font: inherit; font-size: 12.8px; font-weight: 550;
  line-height: 1; padding: 9px 15px; border-radius: 999px; cursor: pointer; white-space: nowrap;
  border: 1px solid var(--sc-hair); color: var(--sc-ink);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 82%, transparent);
  backdrop-filter: blur(12px) saturate(1.2);
  transition: transform .2s var(--sc-ease), background .2s, box-shadow .25s, opacity .2s;
}
.sc-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 97%, transparent); box-shadow: 0 8px 22px -10px rgba(0, 0, 0, .28); transform: translateY(-1px); }
.sc-btn:active:not(:disabled) { transform: scale(.965); }
.sc-btn:disabled { opacity: .45; cursor: default; }
.sc-btn:focus-visible { outline: 2px solid var(--sc-accent); outline-offset: 2px; }
.sc-btn svg { width: 13px; height: 13px; }
.sc-btn-danger {
  border-color: transparent; color: #fff;
  background: linear-gradient(180deg, #ff4f45, var(--sc-danger));
  box-shadow: 0 8px 20px -8px color-mix(in srgb, var(--sc-danger) 65%, transparent);
}
.sc-btn-danger:hover:not(:disabled) { background: linear-gradient(180deg, #ff5f55, #ff2d20); }
.sc-spin { animation: sc-spin 1s linear infinite; }

/* ── cards ──────────────────────────────────────────────────────────── */
.sc-card {
  position: relative; padding: 20px 22px; border-radius: 20px; border: 1px solid var(--sc-hair);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, transparent);
  backdrop-filter: blur(18px) saturate(1.3);
  box-shadow: 0 1px 2px rgba(0, 0, 0, .03), 0 16px 40px -26px rgba(0, 0, 0, .28);
  animation: sc-rise .6s var(--sc-ease) both;
}
.sc-card:nth-of-type(1) { animation-delay: .04s; }
.sc-card:nth-of-type(2) { animation-delay: .09s; }
.sc-card:nth-of-type(3) { animation-delay: .14s; }
.sc-card:nth-of-type(4) { animation-delay: .19s; }
.sc-card:nth-of-type(5) { animation-delay: .24s; }
.sc-card-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
.sc-card-title { margin: 0; font-size: 14.5px; font-weight: 620; letter-spacing: -.01em; }
.sc-hint { font-size: 12.2px; line-height: 1.6; color: var(--sc-ink-3); }
.sc-muted { color: var(--sc-ink-3); }

/* ── fields ─────────────────────────────────────────────────────────── */
.sc-field-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.sc-field { display: inline-flex; align-items: center; gap: 7px; font-size: 13.2px; line-height: 1.6; }
.sc-field-text { color: var(--sc-ink-2); }
.sc-field-unit { color: var(--sc-ink-3); font-size: 12.2px; }
.sc-select {
  appearance: none; max-width: 440px; padding: 9px 34px 9px 14px; border-radius: 12px; font: inherit; font-size: 13.2px;
  color: var(--sc-ink); border: 1px solid var(--sc-hair); cursor: pointer;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.6 4.4 6 7.8l3.4-3.4' fill='none' stroke='%238a8a8e' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 13px center / 11px;
  transition: border-color .2s, box-shadow .2s, background .2s;
}
.sc-select:hover { border-color: color-mix(in srgb, var(--sc-accent) 40%, var(--sc-hair)); }
.sc-select:focus-visible { outline: none; border-color: color-mix(in srgb, var(--sc-accent) 65%, transparent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--sc-accent) 15%, transparent); }
.sc-num, .sc-time {
  box-sizing: border-box; padding: 7px 10px; border-radius: 11px; font: inherit; font-size: 13.2px; text-align: center;
  font-variant-numeric: tabular-nums; color: var(--sc-ink);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l2) 82%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 78%, transparent);
  transition: border-color .2s, box-shadow .2s, background .2s, opacity .25s;
}
.sc-num { width: 76px; flex: 0 0 auto; }
.sc-time { width: 106px; flex: 0 0 auto; font-variant-numeric: tabular-nums; }
.sc-num:hover:not(:disabled), .sc-time:hover:not(:disabled) { border-color: color-mix(in srgb, var(--sc-accent) 38%, var(--sc-hair)); }
.sc-num:focus, .sc-time:focus { outline: none; border-color: color-mix(in srgb, var(--sc-accent) 65%, transparent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--sc-accent) 15%, transparent); background: var(--dsw-alias-bg-layer-1); }
.sc-num:disabled { opacity: .38; }

/* ── switch ─────────────────────────────────────────────────────────── */
.sc-switch { position: relative; display: inline-flex; flex: 0 0 auto; width: 42px; height: 25px; cursor: pointer; }
.sc-switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.sc-switch-track {
  position: relative; width: 42px; height: 25px; border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-3) 90%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-border-l2) 60%, transparent);
  transition: background .3s var(--sc-ease), box-shadow .3s;
}
.sc-switch-track::after {
  content: ''; position: absolute; top: 2.5px; left: 2.5px; width: 20px; height: 20px; border-radius: 50%;
  background: #fff; box-shadow: 0 2px 5px rgba(0, 0, 0, .24), 0 0 0 .5px rgba(0, 0, 0, .04);
  transition: transform .32s var(--sc-ease), width .18s;
}
.sc-switch input:checked + .sc-switch-track {
  background: linear-gradient(140deg, var(--sc-accent), var(--sc-accent-2));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sc-accent) 40%, transparent), 0 4px 12px -4px color-mix(in srgb, var(--sc-accent) 55%, transparent);
}
.sc-switch input:checked + .sc-switch-track::after { transform: translateX(17px); }
.sc-switch input:active + .sc-switch-track::after { width: 23px; }
.sc-switch input:focus-visible + .sc-switch-track { outline: 2px solid var(--sc-accent); outline-offset: 3px; }
.sc-switch input:disabled ~ .sc-switch-track { opacity: .4; }

/* ── checkbox ───────────────────────────────────────────────────────── */
.sc-check { position: relative; display: inline-flex; flex: 0 0 auto; width: 20px; height: 20px; cursor: pointer; }
.sc-check input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.sc-check-box {
  display: grid; place-items: center; width: 20px; height: 20px; border-radius: 7px;
  border: 1.5px solid color-mix(in srgb, var(--sc-ink-3) 52%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 70%, transparent);
  transition: background .22s var(--sc-ease), border-color .22s, transform .18s var(--sc-ease);
}
.sc-check-box svg { width: 12px; height: 12px; color: #fff; opacity: 0; transform: scale(.5); transition: opacity .14s, transform .24s var(--sc-ease); }
.sc-check input:checked + .sc-check-box {
  border-color: transparent; background: linear-gradient(140deg, var(--sc-accent), var(--sc-accent-2));
  animation: sc-pop .36s var(--sc-ease);
}
.sc-check input:checked + .sc-check-box svg { opacity: 1; transform: scale(1); }
.sc-check input:focus-visible + .sc-check-box { outline: 2px solid var(--sc-accent); outline-offset: 2px; }
.sc-check:hover .sc-check-box { border-color: color-mix(in srgb, var(--sc-accent) 55%, transparent); }

/* ── rule rows ──────────────────────────────────────────────────────── */
.sc-rules { display: flex; flex-direction: column; gap: 2px; margin: 0 -10px; }
.sc-toggle-row {
  display: flex; align-items: center; gap: 13px; padding: 10px 12px; border-radius: 14px;
  font-size: 13.4px; color: var(--sc-ink-2); transition: background .24s var(--sc-ease), color .24s;
}
.sc-toggle-row:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 62%, transparent); }
.sc-toggle-row[data-on='true'] {
  color: var(--sc-ink);
  background: linear-gradient(90deg, color-mix(in srgb, var(--sc-accent) 8%, transparent), transparent 62%);
}
.sc-toggle-label { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sc-toggle-label .sc-field { display: grid; grid-template-columns: 132px 76px auto; align-items: center; gap: 10px; width: 100%; }
.sc-toggle-label .sc-field-text { white-space: nowrap; }

/* ── segmented control ──────────────────────────────────────────────── */
.sc-segments {
  position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 0;
  padding: 3px; border-radius: 13px; border: 1px solid var(--sc-hair);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 78%, transparent);
}
.sc-segments-thumb {
  position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc(50% - 3px); border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 98%, transparent);
  box-shadow: 0 1px 2px rgba(0, 0, 0, .07), 0 8px 18px -10px rgba(0, 0, 0, .3);
  transition: transform .36s var(--sc-ease);
}
.sc-segments[data-index='1'] .sc-segments-thumb { transform: translateX(100%); }
.sc-segments button {
  position: relative; z-index: 1; border: 0; background: transparent; font: inherit; font-size: 12.6px; font-weight: 550;
  color: var(--sc-ink-2); padding: 8px 14px; border-radius: 10px; cursor: pointer; white-space: nowrap;
  transition: color .24s var(--sc-ease);
}
.sc-segments button[data-on='true'] { color: var(--sc-ink); }
.sc-segments button:focus-visible { outline: 2px solid var(--sc-accent); outline-offset: 1px; }
.sc-seg-sm button { padding: 6px 12px; font-size: 12.2px; }

/* ── schedule ───────────────────────────────────────────────────────── */
.sc-schedule-body { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; padding-left: 55px; animation: sc-drop .42s var(--sc-ease) both; }
.sc-schedule-meta {
  display: flex; flex-direction: column; gap: 5px; padding: 11px 14px; border-radius: 14px; font-size: 12.6px; color: var(--sc-ink-2);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 72%, transparent);
  border: 1px solid color-mix(in srgb, var(--sc-hair) 70%, transparent);
}
.sc-schedule-meta strong { font-weight: 620; color: var(--sc-ink); }
.sc-dot { display: inline-block; width: 7px; height: 7px; margin-right: 9px; border-radius: 50%; background: #34c759; vertical-align: middle; animation: sc-pulse 2.6s ease-out infinite; }

/* ── toolbar ────────────────────────────────────────────────────────── */
.sc-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
.sc-spacer { flex: 1 1 auto; }
.sc-tool-btn {
  display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 12.6px; font-weight: 550;
  color: var(--sc-ink-2); background: transparent; border: 0; padding: 7px 10px; border-radius: 10px; cursor: pointer;
  transition: background .2s, color .2s, transform .18s var(--sc-ease);
}
.sc-tool-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 76%, transparent); color: var(--sc-ink); }
.sc-tool-btn:active:not(:disabled) { transform: scale(.96); }
.sc-tool-btn:disabled { opacity: .38; cursor: default; }
.sc-tool-btn:focus-visible { outline: 2px solid var(--sc-accent); outline-offset: 1px; }
.sc-select-all { display: inline-flex; align-items: center; gap: 9px; font-size: 12.6px; font-weight: 550; color: var(--sc-ink-2); padding: 5px 8px 5px 4px; border-radius: 10px; transition: background .2s, color .2s; }
.sc-select-all:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 70%, transparent); color: var(--sc-ink); }
.sc-search-wrap { position: relative; display: inline-flex; align-items: center; }
.sc-search-icon { position: absolute; left: 12px; width: 13px; height: 13px; color: var(--sc-ink-3); pointer-events: none; }
.sc-search {
  width: 232px; box-sizing: border-box; padding: 8px 13px 8px 33px; border-radius: 999px; font: inherit; font-size: 12.6px;
  color: var(--sc-ink); border: 1px solid var(--sc-hair);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 66%, transparent);
  transition: border-color .2s, box-shadow .2s, background .2s, width .3s var(--sc-ease);
}
.sc-search::placeholder { color: var(--sc-ink-3); }
.sc-search:focus { outline: none; width: 268px; border-color: color-mix(in srgb, var(--sc-accent) 60%, transparent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--sc-accent) 14%, transparent); background: var(--dsw-alias-bg-layer-1); }

/* ── table ──────────────────────────────────────────────────────────── */
.sc-table-wrap {
  border-radius: 16px; border: 1px solid var(--sc-hair); overflow-x: auto;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 55%, transparent);
}
.sc-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 12.8px; }
.sc-table th {
  text-align: left; font-size: 10.5px; font-weight: 620; letter-spacing: .085em; text-transform: uppercase; color: var(--sc-ink-3);
  padding: 11px 14px; white-space: nowrap; border-bottom: 1px solid var(--sc-hair);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 45%, transparent);
}
.sc-table td { padding: 12px 14px; vertical-align: middle; border-bottom: 1px solid color-mix(in srgb, var(--sc-hair) 58%, transparent); transition: background .22s var(--sc-ease); }
.sc-table tbody tr:last-child td { border-bottom: 0; }
.sc-table tbody tr:hover td { background: color-mix(in srgb, var(--sc-accent) 5%, transparent); }
.sc-table tbody tr.sc-sel td { background: color-mix(in srgb, var(--sc-accent) 10%, transparent); }
.sc-table tbody tr.sc-sel td:first-child { box-shadow: inset 3px 0 0 var(--sc-accent); }
.sc-cell-check { width: 44px; }
.sc-cell-title { min-width: 220px; max-width: 420px; }
.sc-session-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--sc-ink); font-weight: 500; }
.sc-session-id { margin-top: 3px; font-size: 10.8px; letter-spacing: .02em; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--sc-ink-3); }
.sc-nowrap { white-space: nowrap; }
.sc-nums { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.sc-badges { display: flex; gap: 5px; flex-wrap: wrap; }
.sc-badge {
  padding: 2.5px 8px; border-radius: 999px; font-size: 10.4px; font-weight: 550; line-height: 1.5;
  border: 1px solid color-mix(in srgb, var(--sc-hair) 80%, transparent); color: var(--sc-ink-2);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 65%, transparent);
}
.sc-badge-run { border-color: transparent; background: color-mix(in srgb, #34c759 17%, transparent); color: color-mix(in srgb, #34c759 62%, var(--sc-ink)); }
.sc-badge-warn { border-color: transparent; background: color-mix(in srgb, #ff9f0a 19%, transparent); color: color-mix(in srgb, #ff9f0a 58%, var(--sc-ink)); }
.sc-badge-pin { border-color: transparent; background: color-mix(in srgb, var(--sc-accent) 14%, transparent); color: color-mix(in srgb, var(--sc-accent) 72%, var(--sc-ink)); }
.sc-badge-sched { border-color: transparent; background: color-mix(in srgb, #7a5af8 15%, transparent); color: color-mix(in srgb, #7a5af8 66%, var(--sc-ink)); }

/* ── list controls: filter chips, grouping, sorting, row actions ─────── */
.sc-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 12px; }
.sc-chips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.sc-chip {
  font: inherit; font-size: 12.2px; font-weight: 550; line-height: 1.5; padding: 6px 11px; border-radius: 999px; cursor: pointer;
  color: var(--sc-ink-2); border: 1px solid color-mix(in srgb, var(--sc-hair) 90%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent);
  transition: background .2s, color .2s, border-color .2s, transform .18s var(--sc-ease);
}
.sc-chip:hover { color: var(--sc-ink); border-color: color-mix(in srgb, var(--sc-accent) 40%, var(--sc-hair)); }
.sc-chip:active { transform: scale(.96); }
.sc-chip:focus-visible { outline: 2px solid var(--sc-accent); outline-offset: 1px; }
.sc-chip[data-on="true"] {
  border-color: transparent; color: color-mix(in srgb, var(--sc-accent) 78%, var(--sc-ink));
  background: color-mix(in srgb, var(--sc-accent) 14%, transparent);
}
.sc-control { display: inline-flex; align-items: center; gap: 6px; font-size: 12.2px; color: var(--sc-ink-3); white-space: nowrap; }
.sc-select-sm { padding: 6px 30px 6px 11px; border-radius: 10px; font-size: 12.4px; background-position: right 11px center; }
.sc-dir {
  display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; padding: 0;
  border-radius: 10px; border: 1px solid var(--sc-hair); color: var(--sc-ink-2); cursor: pointer;
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 72%, transparent);
  transition: background .2s, color .2s, transform .18s var(--sc-ease);
}
.sc-dir:hover { color: var(--sc-ink); border-color: color-mix(in srgb, var(--sc-accent) 40%, var(--sc-hair)); }
.sc-dir:active { transform: scale(.94); }
.sc-group-row td {
  padding: 8px 14px; font-size: 11.4px; font-weight: 620; letter-spacing: .04em; color: var(--sc-ink-2);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 58%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--sc-hair) 70%, transparent);
}
.sc-group-row .sc-hint { margin-left: 8px; font-weight: 500; letter-spacing: 0; }
.sc-cell-actions { width: 46px; text-align: right; }
.sc-row-btn {
  display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; padding: 0;
  border: 0; border-radius: 8px; background: transparent; color: var(--sc-ink-3); cursor: pointer;
  opacity: .55; transition: opacity .18s, background .2s, color .2s, transform .18s var(--sc-ease);
}
.sc-table tbody tr:hover .sc-row-btn, .sc-row-btn:focus-visible { opacity: 1; }
.sc-row-btn:hover { opacity: 1; }
.sc-row-btn:hover { color: #d70015; background: color-mix(in srgb, #ff3b30 12%, transparent); }
.sc-row-btn:active { transform: scale(.9); }
.sc-ws-link {
  font: inherit; padding: 0; border: 0; background: none; color: var(--sc-ink-2); cursor: pointer; border-radius: 6px;
  text-align: left; transition: color .2s;
}
.sc-ws-link:hover { color: var(--sc-accent); text-decoration: underline; text-underline-offset: 2px; }

/* ── protected kinds ────────────────────────────────────────────────── */
.sc-protect { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--sc-hair); }
.sc-protect-head { display: flex; align-items: baseline; gap: 10px; padding: 0 2px 2px; }
.sc-protect-count { margin-left: auto; font-variant-numeric: tabular-nums; }
.sc-protect-note { margin: 0 2px 6px; font-size: 12.2px; line-height: 1.6; color: var(--sc-ink-3); }

/* ── empty / status ─────────────────────────────────────────────────── */
.sc-empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 48px 18px; color: var(--sc-ink-3); font-size: 13px; }
.sc-empty svg { width: 44px; height: 44px; opacity: .45; }
.sc-progress { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; font-size: 12.4px; color: var(--sc-ink-2); }
.sc-bar { position: relative; flex: 1 1 auto; min-width: 140px; height: 5px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-bg-layer-3) 80%, transparent); }
.sc-bar-fill { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: linear-gradient(90deg, var(--sc-accent), var(--sc-accent-2)); transition: width .3s var(--sc-ease); overflow: hidden; }
.sc-bar-fill::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(255, 255, 255, .6), transparent); animation: sc-shimmer 1.25s linear infinite; }

/* ── floating selection bar ─────────────────────────────────────────── */
.sc-float {
  position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 30; display: flex; align-items: center; gap: 18px;
  padding: 9px 10px 9px 20px; border-radius: 999px; border: 1px solid var(--sc-hair);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 80%, transparent);
  backdrop-filter: blur(22px) saturate(1.7);
  box-shadow: 0 24px 60px -18px rgba(0, 0, 0, .42), 0 2px 8px rgba(0, 0, 0, .08);
  animation: sc-float-in .44s var(--sc-ease) both;
}
.sc-float-info { display: flex; align-items: baseline; gap: 10px; font-size: 13px; white-space: nowrap; }
.sc-float-info strong { font-weight: 620; }

/* ── modal ──────────────────────────────────────────────────────────── */
.sc-mask {
  position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 24px;
  background: color-mix(in srgb, #000 28%, transparent);
  backdrop-filter: blur(10px) saturate(1.15);
  animation: sc-fade .24s ease both;
}
.sc-sheet {
  width: min(520px, 100%); box-sizing: border-box; padding: 26px 28px 22px; border-radius: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 96%, transparent);
  border: 1px solid var(--sc-hair);
  box-shadow: 0 40px 90px -30px rgba(0, 0, 0, .55);
  animation: sc-sheet .44s var(--sc-ease) both;
}
.sc-sheet h2 { margin: 0 0 10px; font-size: 17px; font-weight: 620; letter-spacing: -.01em; }
.sc-sheet-body { margin: 0; font-size: 13.2px; line-height: 1.68; color: var(--sc-ink-2); }
.sc-preview {
  margin: 14px 0 0; padding: 12px 14px 12px 30px; max-height: 150px; overflow-y: auto;
  font-size: 12.2px; line-height: 1.8; color: var(--sc-ink-2); border-radius: 14px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 80%, transparent);
  border: 1px solid color-mix(in srgb, var(--sc-hair) 65%, transparent);
}
.sc-warn { margin: 14px 0 0; font-size: 12px; font-weight: 550; color: var(--sc-danger); }
.sc-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }

/* ── toast ──────────────────────────────────────────────────────────── */
.sc-toast {
  position: fixed; top: 18px; left: 50%; transform: translateX(-50%); z-index: 60; display: flex; align-items: flex-start; gap: 13px;
  width: min(560px, calc(100vw - 32px)); box-sizing: border-box; padding: 13px 14px 13px 16px; border-radius: 16px;
  border: 1px solid var(--sc-hair);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 92%, transparent);
  backdrop-filter: blur(20px) saturate(1.5);
  box-shadow: 0 24px 60px -22px rgba(0, 0, 0, .45);
  animation: sc-toast-in .42s var(--sc-ease) both;
}
.sc-toast-dot { flex: 0 0 auto; width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; background: #34c759; }
.sc-toast-error .sc-toast-dot { background: var(--sc-danger); }
.sc-toast-warn .sc-toast-dot { background: #ff9f0a; }
.sc-toast .sc-toast-body { flex: 1 1 auto; min-width: 0; font-size: 12.8px; line-height: 1.62; color: var(--sc-ink); }
.sc-toast-list { margin: 6px 0 0; padding-left: 16px; font-size: 11.6px; color: var(--sc-ink-2); }

.sc-inline {
  display: flex; align-items: center; gap: 12px; padding: 11px 16px; border-radius: 15px;
  border: 1px solid var(--sc-hair);
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 82%, transparent);
  backdrop-filter: blur(14px); animation: sc-drop .36s var(--sc-ease) both;
}
.sc-inline-error {
  border-color: color-mix(in srgb, var(--sc-danger) 26%, transparent);
  background: color-mix(in srgb, var(--sc-danger) 9%, var(--dsw-alias-bg-layer-1));
}
.sc-inline-text { flex: 1 1 auto; min-width: 0; font-size: 12.6px; line-height: 1.6; }
/* ── motion ─────────────────────────────────────────────────────────── */
@keyframes sc-rise { from { opacity: 0; transform: translateY(12px) scale(.994); } to { opacity: 1; transform: none; } }
@keyframes sc-drop { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
@keyframes sc-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes sc-pop { 0% { transform: scale(.84); } 58% { transform: scale(1.07); } 100% { transform: scale(1); } }
@keyframes sc-float-in { from { opacity: 0; transform: translate(-50%, 20px) scale(.96); } to { opacity: 1; transform: translate(-50%, 0) scale(1); } }
@keyframes sc-toast-in { from { opacity: 0; transform: translate(-50%, -16px) scale(.97); } to { opacity: 1; transform: translate(-50%, 0) scale(1); } }
@keyframes sc-sheet { from { opacity: 0; transform: translateY(16px) scale(.94); } to { opacity: 1; transform: none; } }
@keyframes sc-shimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes sc-spin { to { transform: rotate(360deg); } }
@keyframes sc-pulse { 0% { box-shadow: 0 0 0 0 rgba(52, 199, 89, .45); } 70% { box-shadow: 0 0 0 7px rgba(52, 199, 89, 0); } 100% { box-shadow: 0 0 0 0 rgba(52, 199, 89, 0); } }
@media (prefers-reduced-motion: reduce) {
  .sc-page *, .sc-page *::before, .sc-page *::after { animation: none !important; transition: none !important; }
}
`
    function CheckIcon() {
          return h('svg', {
            viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor',
            strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
          }, h('path', { d: 'M2.4 6.4 4.9 8.9 9.6 3.4' }))
        }

        function RefreshIcon({ spin }) {
          return h('svg', {
            viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6,
            strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
            className: spin ? 'sc-spin' : undefined,
          },
            h('path', { d: 'M13.2 8a5.2 5.2 0 1 1-1.8-3.9' }),
            h('path', { d: 'M13.3 2.5v2.7h-2.7' }),
          )
        }

        function SearchIcon() {
          return h('svg', {
            viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6,
            strokeLinecap: 'round', className: 'sc-search-icon', 'aria-hidden': 'true',
          },
            h('circle', { cx: 7, cy: 7, r: 4.3 }),
            h('path', { d: 'M10.3 10.3 13.4 13.4' }),
          )
        }

        function TrayIcon() {
          return h('svg', {
            viewBox: '0 0 32 32', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4,
            strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
          },
            h('path', { d: 'M5 12.5h6.5l2 3H26a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V12.5Z' }),
            h('path', { d: 'M5 12.5V9a2 2 0 0 1 2-2h6l2 3h7' }),
          )
        }


    /** Colour app icon, inlined so the sidebar never needs an asset route. */
    const APP_ICON = 'data:image/png;base64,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'

    /** Small monochrome trash glyph for the delete button. */
    function TrashIcon({ size }) {
      const edge = typeof size === 'number' && size > 0 ? size : 16
      return h('svg', {
        viewBox: '0 0 16 16', width: edge, height: edge, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('path', { d: 'M3 4.5h10' }),
        h('path', { d: 'M6.2 4.5V3.3h3.6v1.2' }),
        h('path', { d: 'M4.4 4.5 5 12.2c.05.6.55 1 1.15 1h3.7c.6 0 1.1-.4 1.15-1l.6-7.7' }),
        h('path', { d: 'M6.7 7v3.4M9.3 7v3.4' }),
      )
    }

    /** Sidebar entry: the generated colour icon. */
    function PanelIcon({ size }) {
      const edge = typeof size === 'number' && size > 0 ? size : 18
      return h('img', {
        src: APP_ICON, width: edge, height: edge, alt: '', draggable: false, 'aria-hidden': 'true',
        style: { display: 'block', width: edge + 'px', height: edge + 'px', borderRadius: '26%', objectFit: 'cover' },
      })
    }

    function CleanerPage(props) {
      const t = props.t
      const initialSettings = useMemo(loadSettings, [])
      const [scan, setScan] = useState({ status: 'idle', error: null })
      const [rows, setRows] = useState([])
      const [scope, setScope] = useState(initialSettings.scope)
      const [rules, setRules] = useState(initialSettings.rules)
      const [combine, setCombine] = useState(initialSettings.combine)
      const [include, setInclude] = useState(initialSettings.include)
      const [selected, setSelected] = useState(() => new Set())
      // Rule hits drive the selection until the user picks rows by hand.
      const [ruleDriven, setRuleDriven] = useState(true)
      const [search, setSearch] = useState('')
      const [metrics, setMetrics] = useState('idle')
      const [busy, setBusy] = useState(null)
      const [confirming, setConfirming] = useState(false)
      const [notice, setNotice] = useState(null)
      const [schedule, setSchedule] = useState(null)
      const [hostInfo, setHostInfo] = useState({ nextRunAt: null, lastRun: null, serverTime: null })
      // One-row delete target; the multi-select path keeps using `confirming`.
      const [single, setSingle] = useState(null)
      const [groupBy, setGroupBy] = useState('none')
      const [sortKey, setSortKey] = useState('updated')
      const [sortAsc, setSortAsc] = useState(false)
      const [flags, setFlags] = useState([])
      const scanToken = useRef(0)
      const cancelRef = useRef(null)
      const configSignature = useRef('')

      async function runMetrics(ids, token) {
        if (ids.length === 0) { setMetrics('ready'); return }
        setMetrics('loading')
        for (let index = 0; index < ids.length; index += METRICS_CHUNK) {
          const chunk = ids.slice(index, index + METRICS_CHUNK)
          try {
            const result = await call({ action: 'metrics', ids: chunk })
            if (token !== scanToken.current) return
            const blocks = result.metrics || {}
            setRows(previous => previous.map(row => {
              const block = blocks[row.id]
              if (!block) return row
              // The stored title projection is nicer than the first-prompt fallback.
              return { ...row, ...block, title: row.title || block.title || null }
            }))
          } catch {
            // Rows in a failed chunk keep null statistics; the rule reports the gap.
          }
        }
        if (token === scanToken.current) setMetrics('ready')
      }

      async function runScan() {
        const token = ++scanToken.current
        setScan({ status: 'scanning', error: null })
        setMetrics('idle')
        setNotice(null)
        try {
          const result = await call({ action: 'scan' })
          if (token !== scanToken.current) return
          const sessions = Array.isArray(result.sessions) ? result.sessions : []
          setRows(sessions)
          setScan({ status: 'ready', error: null })
          void runMetrics(sessions.map(row => row.id), token)
        } catch (error) {
          if (token !== scanToken.current) return
          setScan({ status: 'error', error: String(error && error.message ? error.message : error) })
        }
      }

      useEffect(() => { void runScan() }, [])

      // The Host owns the schedule: adopt its stored timing, then keep it in
      // sync with this panel (rules, scope, and timing).
      useEffect(() => {
        let cancelled = false
        void (async () => {
          try {
            const result = await call({ action: 'state' })
            if (cancelled) return
            setSchedule(result.schedule !== null && typeof result.schedule === 'object'
              ? { ...DEFAULT_SCHEDULE, ...result.schedule }
              : { ...DEFAULT_SCHEDULE })
            setHostInfo({
              nextRunAt: typeof result.nextRunAt === 'number' ? result.nextRunAt : null,
              lastRun: result.lastRun !== null && typeof result.lastRun === 'object' ? result.lastRun : null,
              serverTime: typeof result.serverTime === 'number' ? result.serverTime : null,
            })
          } catch {
            if (!cancelled) setSchedule({ ...DEFAULT_SCHEDULE })
          }
        })()
        return () => { cancelled = true }
      }, [])

      useEffect(() => {
        if (schedule === null) return undefined
        const payload = { action: 'configure', settings: { scope, rules, combine, include }, schedule }
        const signature = JSON.stringify(payload)
        if (configSignature.current === signature) return undefined
        const timer = setTimeout(() => {
          configSignature.current = signature
          void call(payload)
            .then((result) => {
              setHostInfo({
                nextRunAt: typeof result.nextRunAt === 'number' ? result.nextRunAt : null,
                lastRun: result.lastRun !== null && typeof result.lastRun === 'object' ? result.lastRun : null,
                serverTime: typeof result.serverTime === 'number' ? result.serverTime : null,
              })
            })
            .catch(() => { configSignature.current = '' })
        }, 500)
        return () => clearTimeout(timer)
      }, [schedule, scope, rules, combine, include])

      useEffect(() => {
        try {
          window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ scope, rules, combine, include }))
        } catch {
          // A full or disabled storage must not break the panel.
        }
      }, [scope, rules, combine, include])

      useEffect(() => {
        if (!confirming && single === null) return undefined
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          setConfirming(false)
          setSingle(null)
        }
        window.addEventListener('keydown', onKey)
        if (cancelRef.current) cancelRef.current.focus()
        return () => { window.removeEventListener('keydown', onKey) }
      }, [confirming, single])

      const workspaces = useMemo(() => {
        const byCwd = new Map()
        for (const row of rows) {
          const key = row.cwd || ''
          const entry = byCwd.get(key) || { key, title: row.workspace || null, count: 0, bytes: 0 }
          entry.count += 1
          entry.bytes += typeof row.sizeBytes === 'number' ? row.sizeBytes : 0
          if (!entry.title && row.workspace) entry.title = row.workspace
          byCwd.set(key, entry)
        }
        // Sessions whose cwd is not a registered workspace still get their own
        // bucket: they are what the "未分组" label and the workspace column show.
        return [...byCwd.values()]
          .map(entry => ({ ...entry, registered: typeof entry.title === 'string' && entry.title.length > 0 }))
          .sort((left, right) => right.count - left.count || String(left.key).localeCompare(String(right.key)))
      }, [rows])

      const scoped = useMemo(() => {
        const needle = search.trim().toLowerCase()
        return rows.filter((row) => {
          if (scope !== 'all' && (row.cwd || '') !== scope) return false
          if (needle.length === 0) return true
          const haystack = `${row.title || ''} ${row.cwd || ''} ${row.workspace || ''}`.toLowerCase()
          return haystack.includes(needle)
        })
      }, [rows, scope, search])

      const activeRules = ['age', 'keep', 'context', 'blank'].filter(key => rules[key].on)

      // Pinned Sessions and Schedule-owned Sessions stay out of the rule result
      // unless their toggle is on; they do not occupy a "keep the newest" slot.
      const keptBack = (row) => (!include.pinned && row.pinned === true) || (!include.scheduled && row.scheduled === true)
      const pinnedCount = rows.filter(row => row.pinned === true).length
      const scheduledCount = rows.filter(row => row.scheduled === true).length

      const hits = useMemo(() => {
        const matched = new Map()
        if (activeRules.length === 0) return matched
        const now = Date.now()
        const ranked = [...scoped].filter(row => !keptBack(row)).sort((left, right) => (right.updatedAt || 0) - (left.updatedAt || 0))
        ranked.forEach((row, index) => {
          const reasons = []
          if (rules.age.on && typeof row.updatedAt === 'number' && now - row.updatedAt > rules.age.days * DAY_MS) reasons.push('age')
          if (rules.keep.on && index >= rules.keep.count) reasons.push('keep')
          if (rules.context.on && typeof row.tokens === 'number' && row.tokens >= rules.context.tokens) reasons.push('context')
          if (rules.blank.on && row.blank === true) reasons.push('blank')
          const hit = combine === 'all' ? reasons.length === activeRules.length : reasons.length > 0
          if (hit) matched.set(row.id, reasons)
        })
        return matched
      }, [scoped, rules, combine, include])

      // ── filter chips、排序、分组 ────────────────────────────────────────
      // Chips narrow what the table shows; they never change the rule result
      // above it (that stays keyed to the workspace + search scope).
      const matchesFlag = (row, key) => {
        if (key === 'hit') return hits.has(row.id)
        if (key === 'pinned') return row.pinned === true
        if (key === 'scheduled') return row.scheduled === true
        if (key === 'blank') return row.blank === true
        if (key === 'live') return row.live === true || row.running === true
        return !row.workspace
      }

      const visible = useMemo(() => {
        const filtered = flags.length === 0 ? scoped : scoped.filter(row => flags.every(key => matchesFlag(row, key)))
        const valueOf = (row) => {
          if (sortKey === 'created') return row.createdAt || 0
          if (sortKey === 'size') return typeof row.sizeBytes === 'number' ? row.sizeBytes : -1
          if (sortKey === 'messages') return typeof row.messages === 'number' ? row.messages : -1
          if (sortKey === 'context') return typeof row.tokens === 'number' ? row.tokens : -1
          if (sortKey === 'title') return (row.title || '').toLowerCase()
          return row.updatedAt || row.createdAt || 0
        }
        const direction = sortAsc ? 1 : -1
        return [...filtered].sort((left, right) => {
          const a = valueOf(left)
          const b = valueOf(right)
          if (typeof a === 'string' || typeof b === 'string') return direction * String(a).localeCompare(String(b), 'zh')
          if (a === b) return 0
          return direction * (a > b ? 1 : -1)
        })
      }, [scoped, flags, hits, sortKey, sortAsc])

      const groups = useMemo(() => {
        if (groupBy === 'none') return [{ key: 'all', title: null, rows: visible }]
        const bucket = new Map()
        for (const row of visible) {
          const key = groupBy === 'workspace'
            ? (row.cwd || '')
            : row.running || row.live ? 'live' : row.pinned ? 'pinned' : row.scheduled ? 'scheduled' : row.blank ? 'blank' : 'normal'
          const entry = bucket.get(key) || { key, rows: [] }
          entry.rows.push(row)
          bucket.set(key, entry)
        }
        const statusTitle = {
          live: t('filterLive'), pinned: t('filterPinned'), scheduled: t('filterScheduled'),
          blank: t('filterBlank'), normal: t('groupAll'),
        }
        const statusOrder = ['live', 'pinned', 'scheduled', 'blank', 'normal']
        const buckets = [...bucket.values()]
        if (groupBy === 'status') {
          buckets.sort((left, right) => statusOrder.indexOf(left.key) - statusOrder.indexOf(right.key))
        }
        return buckets.map((entry) => {
          let title
          if (groupBy === 'workspace') {
            const known = workspaces.find(item => item.key === entry.key)
            if (entry.key === '') title = t('noWorkspace')
            else if (known && known.title) title = known.title
            else title = t('ungrouped') + ' · ' + (basename(entry.key) || entry.key)
          } else {
            title = statusTitle[entry.key] || entry.key
          }
          const bytesTotal = entry.rows.reduce((sum, row) => sum + (typeof row.sizeBytes === 'number' ? row.sizeBytes : 0), 0)
          return { ...entry, title, bytesTotal }
        })
      }, [visible, groupBy, workspaces, t])

      const ruleSignature = JSON.stringify({ rules, combine, scope, include })

      useEffect(() => { setRuleDriven(true) }, [ruleSignature])

      useEffect(() => {
        if (!ruleDriven) return
        setSelected(new Set(hits.keys()))
      }, [hits, ruleDriven])

      const selectedRows = useMemo(() => rows.filter(row => selected.has(row.id)), [rows, selected])
      const selectedBytes = selectedRows.reduce((sum, row) => sum + (typeof row.sizeBytes === 'number' ? row.sizeBytes : 0), 0)
      // The confirm sheet serves both paths: one row from the table button, or
      // everything currently checked.
      const sheetRows = single !== null ? [single] : selectedRows
      const sheetBytes = sheetRows.reduce((sum, row) => sum + (typeof row.sizeBytes === 'number' ? row.sizeBytes : 0), 0)
      const allSelected = visible.length > 0 && visible.every(row => selected.has(row.id))

      function setRule(key, patch) {
        setRules(previous => ({ ...previous, [key]: { ...previous[key], ...patch } }))
      }

      function toggleRow(id) {
        setRuleDriven(false)
        setSelected((previous) => {
          const next = new Set(previous)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      function toggleAll() {
        setRuleDriven(false)
        setSelected(previous => {
          const next = new Set(previous)
          if (allSelected) {
            for (const row of visible) next.delete(row.id)
          } else {
            for (const row of visible) next.add(row.id)
          }
          return next
        })
      }

      function invert() {
        setRuleDriven(false)
        setSelected((previous) => {
          const next = new Set(previous)
          for (const row of visible) {
            if (next.has(row.id)) next.delete(row.id)
            else next.add(row.id)
          }
          return next
        })
      }

      async function removeRows(targets) {
        if (targets.length === 0) return
        setConfirming(false)
        setSingle(null)
        setBusy({ done: 0, total: targets.length })
        const failed = new Map()
        for (const row of targets) {
          try {
            const result = await call({ action: 'delete', ids: [row.id] })
            const outcome = result.results && result.results[0]
            if (!outcome || outcome.ok !== true) failed.set(row.id, (outcome && outcome.error) || 'failed')
          } catch (error) {
            failed.set(row.id, String(error && error.message ? error.message : error))
          }
          setBusy(current => (current ? { ...current, done: current.done + 1 } : current))
        }
        setBusy(null)
        const removed = targets.filter(row => !failed.has(row.id))
        const removedIds = new Set(removed.map(row => row.id))
        const freed = removed.reduce((sum, row) => sum + (typeof row.sizeBytes === 'number' ? row.sizeBytes : 0), 0)
        setRows(previous => previous.filter(row => !removedIds.has(row.id)))
        setRuleDriven(false)
        setSelected((previous) => {
          const next = new Set(previous)
          for (const id of removedIds) next.delete(id)
          return next
        })
        setNotice({
          kind: failed.size > 0 ? 'warn' : 'ok',
          text: failed.size > 0
            ? t('deletedPartial', { ok: removed.length, failed: failed.size })
            : t('deleted', { count: removed.length, size: bytes(freed) }),
          details: [...failed.entries()].map(([id, error]) => ({ id, error })),
        })
      }

      const workspaceLabel = (entry) => {
        if (!entry || entry.key === '') return t('noWorkspace')
        if (entry.registered && entry.title) return entry.title
        return t('ungrouped') + ' · ' + (basename(entry.key) || entry.key)
      }

      const scanning = scan.status === 'scanning'
      const ruleProgress = metrics === 'loading'

      // One table row; the workspace cell doubles as a shortcut filter and the
      // trailing button deletes just this session (the bulk path stays below).
      const rowNode = (row) => h('tr', {
        key: row.id,
        className: selected.has(row.id) ? 'sc-sel' : undefined,
      },
        h('td', { className: 'sc-cell-check' },
          h('label', { className: 'sc-check' },
            h('input', {
              type: 'checkbox', checked: selected.has(row.id),
              'aria-label': row.title || row.id,
              onChange: () => toggleRow(row.id),
            }),
            h('span', { className: 'sc-check-box' }, h(CheckIcon, null)),
          ),
        ),
        h('td', { className: 'sc-cell-title' },
          h('div', { className: 'sc-session-title', title: row.title || row.id }, row.title || t('noTitle')),
          h('div', { className: 'sc-session-id' }, row.id.replace(/^session-/, '').slice(0, 8)),
        ),
        h('td', null,
          h('button', {
            type: 'button', className: 'sc-ws-link sc-nowrap',
            title: row.cwd || t('noWorkspace'),
            onClick: () => setScope(row.cwd || ''),
          }, row.workspace || (row.cwd ? t('ungrouped') + ' · ' + basename(row.cwd) : t('noWorkspace'))),
        ),
        h('td', null,
          h('div', { className: 'sc-nowrap' }, when(row.updatedAt || row.createdAt)),
          h('div', { className: 'sc-hint' }, age(row.updatedAt || row.createdAt)),
        ),
        h('td', { className: 'sc-nums' }, count(row.messages)),
        h('td', { className: 'sc-nums' }, tokens(row.tokens)),
        h('td', { className: 'sc-nums' }, bytes(row.sizeBytes)),
        h('td', null,
          h('div', { className: 'sc-badges' },
            row.running && h('span', { className: 'sc-badge sc-badge-run' }, t('badgeRunning')),
            !row.running && row.live && h('span', { className: 'sc-badge sc-badge-warn' }, t('badgeLive')),
            row.pinned && h('span', { className: 'sc-badge sc-badge-pin' }, t('badgePinned')),
            row.scheduled && h('span', { className: 'sc-badge sc-badge-sched' }, t('badgeScheduled')),
            row.blank && h('span', { className: 'sc-badge' }, t('badgeBlank')),
            row.subagent && h('span', { className: 'sc-badge sc-badge-warn' }, t('badgeSubagent')),
            !row.blank && !row.running && !row.live && !row.subagent && row.forked && h('span', { className: 'sc-badge' }, t('badgeForked')),
          ),
        ),
        h('td', { className: 'sc-cell-actions' },
          h('button', {
            type: 'button', className: 'sc-row-btn',
            title: t('deleteOne'), 'aria-label': t('deleteOne') + ' · ' + (row.title || row.id),
            onClick: () => setSingle(row),
          }, h(TrashIcon, { size: 13 })),
        ),
      )


      const ruleRow = (key, on, body) => h('div', {
        key, className: 'sc-toggle-row', 'data-on': on ? 'true' : 'false',
      },
        h('label', { className: 'sc-switch' },
          h('input', {
            type: 'checkbox', checked: on,
            onChange: (event) => setRule(key, { on: event.target.checked }),
          }),
          h('span', { className: 'sc-switch-track' }),
        ),
        h('div', { className: 'sc-toggle-label' }, body),
      )

      const protectRow = (key, on, label) => h('div', {
        key, className: 'sc-toggle-row', 'data-on': on ? 'true' : 'false',
      },
        h('label', { className: 'sc-switch' },
          h('input', {
            type: 'checkbox', checked: on,
            'aria-label': label,
            onChange: (event) => setInclude({ ...include, [key]: event.target.checked }),
          }),
          h('span', { className: 'sc-switch-track' }),
        ),
        h('div', { className: 'sc-toggle-label' },
          h('span', { className: 'sc-field-text' }, label),
        ),
      )

      // Success notices fade out on their own; failures wait for the reader.
      useEffect(() => {
        if (notice === null || notice.kind === 'error') return undefined
        const timer = setTimeout(() => setNotice(null), 7000)
        return () => clearTimeout(timer)
      }, [notice])

return h('div', { className: 'sc-page' },
        h('style', null, CSS),

        h('div', { className: 'sc-scroll' },
          h('div', { className: 'sc-inner' },

            h('header', { className: 'sc-head' },
              h('div', { className: 'sc-head-text' },
                h('div', { className: 'sc-eyebrow' }, t('eyebrow')),
                h('h1', { className: 'sc-title' }, t('title')),
                h('p', { className: 'sc-sub' }, t('subtitle')),
              ),
              h('div', { className: 'sc-head-actions' },
                h('button', {
                  type: 'button', className: 'sc-btn', disabled: scanning || busy !== null,
                  onClick: () => { void runScan() },
                },
                  h(RefreshIcon, { spin: scanning }),
                  scanning ? t('scanning') : t('refresh'),
                ),
              ),
            ),

            scan.status === 'error' && h('div', { className: 'sc-inline sc-inline-error' },
              h('div', { className: 'sc-inline-text' }, t('scanFailed') + ': ' + scan.error),
              h('button', {
                type: 'button', className: 'sc-tool-btn', onClick: () => { void runScan() },
              }, t('refresh')),
            ),

            h('section', { className: 'sc-card' },
              h('div', { className: 'sc-card-head' },
                h('h2', { className: 'sc-card-title' }, t('workspace')),
                h('span', { className: 'sc-hint' }, rows.length > 0 ? t('sessionCount', { count: rows.length }) : ''),
              ),
              h('div', { className: 'sc-field-row' },
                h('select', {
                  className: 'sc-select',
                  value: scope,
                  disabled: scanning,
                  'aria-label': t('workspace'),
                  onChange: (event) => setScope(event.target.value),
                },
                  h('option', { value: 'all' }, t('allWorkspaces') + ' · ' + rows.length),
                  workspaces.map(entry => h('option', {
                    key: entry.key || 'none',
                    value: entry.key,
                    title: entry.key || t('noWorkspace'),
                  }, workspaceLabel(entry) + ' · ' + entry.count)),
                ),
                workspaces.some(entry => !entry.registered) && h('span', { className: 'sc-hint' },
                  t('ungroupedHint', {
                    dirs: workspaces.filter(entry => !entry.registered).length,
                    sessions: rows.filter(row => !row.workspace).length,
                  })),
              ),
            ),

            h('section', { className: 'sc-card' },
              h('div', { className: 'sc-card-head' },
                h('h2', { className: 'sc-card-title' }, t('rules')),
                h('span', { className: 'sc-hint' }, t('rulesHint')),
              ),
              h('div', { className: 'sc-rules' },
                ruleRow('age', rules.age.on,
                  h('div', { className: 'sc-field' },
                    h('span', { className: 'sc-field-text' }, t('ruleAgePrefix')),
                    h('input', {
                      type: 'number', className: 'sc-num', min: 1, max: 3650, value: rules.age.days,
                      disabled: !rules.age.on, 'aria-label': t('ruleAgePrefix'),
                      onChange: (event) => setRule('age', { days: clamp(event.target.value, rules.age.days, 1, 3650) }),
                    }),
                    h('span', { className: 'sc-field-unit' }, t('ruleAgeSuffix')),
                  ),
                ),
                ruleRow('keep', rules.keep.on,
                  h('div', { className: 'sc-field' },
                    h('span', { className: 'sc-field-text' }, t('ruleKeepPrefix')),
                    h('input', {
                      type: 'number', className: 'sc-num', min: 1, max: 100000, value: rules.keep.count,
                      disabled: !rules.keep.on, 'aria-label': t('ruleKeepPrefix'),
                      onChange: (event) => setRule('keep', { count: clamp(event.target.value, rules.keep.count, 1, 100_000) }),
                    }),
                    h('span', { className: 'sc-field-unit' }, t('ruleKeepSuffix')),
                  ),
                ),
                ruleRow('context', rules.context.on,
                  h('div', { className: 'sc-field' },
                    h('span', { className: 'sc-field-text' }, t('ruleContextPrefix')),
                    h('input', {
                      type: 'number', className: 'sc-num', min: 1000, max: 10000000, step: 1000, value: rules.context.tokens,
                      disabled: !rules.context.on, 'aria-label': t('ruleContextPrefix'),
                      onChange: (event) => setRule('context', { tokens: clamp(event.target.value, rules.context.tokens, 1000, 10_000_000) }),
                    }),
                    h('span', { className: 'sc-field-unit' }, t('ruleContextSuffix') + (rules.context.on && ruleProgress ? ' · ' + t('metricsLoading') : '')),
                  ),
                ),
                ruleRow('blank', rules.blank.on,
                  h('span', { className: 'sc-field-text' }, t('ruleBlank')),
                ),
              ),

              h('div', { className: 'sc-protect' },
                h('div', { className: 'sc-protect-head' },
                  h('span', { className: 'sc-hint' }, t('protectLabel')),
                  h('span', { className: 'sc-hint sc-protect-count' }, t('protectCount', { pinned: pinnedCount, scheduled: scheduledCount })),
                ),
                h('p', { className: 'sc-protect-note' }, t('protectHint')),
                h('div', { className: 'sc-rules' },
                  protectRow('pinned', include.pinned, t('protectPinned')),
                  protectRow('scheduled', include.scheduled, t('protectScheduled')),
                ),
              ),

              h('div', {
                className: 'sc-field-row',
                style: { marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--sc-hair)' },
              },
                h('span', { className: 'sc-hint' }, t('combine')),
                h('div', {
                  className: 'sc-segments', 'data-index': combine === 'all' ? '1' : '0',
                  role: 'group', 'aria-label': t('combine'),
                },
                  h('div', { className: 'sc-segments-thumb' }),
                  h('button', {
                    type: 'button', 'data-on': combine === 'any' ? 'true' : 'false',
                    onClick: () => setCombine('any'),
                  }, t('combineAny')),
                  h('button', {
                    type: 'button', 'data-on': combine === 'all' ? 'true' : 'false',
                    onClick: () => setCombine('all'),
                  }, t('combineAll')),
                ),
                h('span', { className: 'sc-spacer' }),
                h('span', { className: 'sc-hint' },
                  activeRules.length === 0
                    ? t('noRule')
                    : t('hitCount', { count: hits.size }) + (rules.context.on && metrics !== 'ready' ? ' · ' + t('metricsPending') : ''),
                ),
              ),
            ),

            h('section', { className: 'sc-card' },
              h('div', { className: 'sc-card-head' },
                h('h2', { className: 'sc-card-title' }, t('scheduleTitle')),
                h('span', { className: 'sc-hint' }, t('scheduleHint')),
              ),
              h('div', {
                className: 'sc-toggle-row',
                'data-on': schedule !== null && schedule.enabled ? 'true' : 'false',
                style: { margin: '0 -8px' },
              },
                h('label', { className: 'sc-switch' },
                  h('input', {
                    type: 'checkbox',
                    checked: schedule !== null && schedule.enabled === true,
                    disabled: schedule === null,
                    'aria-label': t('scheduleEnable'),
                    onChange: (event) => {
                      if (schedule === null) return
                      setSchedule({ ...schedule, enabled: event.target.checked })
                    },
                  }),
                  h('span', { className: 'sc-switch-track' }),
                ),
                h('div', { className: 'sc-toggle-label' }, t('scheduleEnable')),
              ),

              schedule !== null && schedule.enabled && h('div', { className: 'sc-schedule-body' },
                h('div', {
                  className: 'sc-segments sc-seg-sm',
                  'data-index': schedule.mode === 'hours' ? '1' : '0',
                  role: 'group', 'aria-label': t('scheduleTitle'),
                  style: { width: '236px' },
                },
                  h('div', { className: 'sc-segments-thumb' }),
                  h('button', {
                    type: 'button', 'data-on': schedule.mode === 'days' ? 'true' : 'false',
                    onClick: () => setSchedule({ ...schedule, mode: 'days' }),
                  }, t('scheduleModeDays')),
                  h('button', {
                    type: 'button', 'data-on': schedule.mode === 'hours' ? 'true' : 'false',
                    onClick: () => setSchedule({ ...schedule, mode: 'hours' }),
                  }, t('scheduleModeHours')),
                ),

                schedule.mode === 'days'
                  ? h('div', { className: 'sc-field' },
                    h('span', { className: 'sc-field-text' }, t('scheduleEvery')),
                    h('input', {
                      type: 'number', className: 'sc-num', min: 1, max: 365, value: schedule.days,
                      'aria-label': t('scheduleDaysAria'),
                      onChange: (event) => setSchedule({ ...schedule, days: whole(event.target.value, 1, 365, schedule.days) }),
                    }),
                    h('span', { className: 'sc-field-unit' }, t('scheduleDaysUnit')),
                    h('input', {
                      type: 'time', className: 'sc-time', value: clock(schedule.hour, schedule.minute),
                      'aria-label': t('scheduleClockAria'),
                      onChange: (event) => {
                        const [hour, minute] = String(event.target.value).split(':')
                        if (hour === undefined || minute === undefined) return
                        setSchedule({
                          ...schedule,
                          hour: whole(hour, 0, 23, schedule.hour),
                          minute: whole(minute, 0, 59, schedule.minute),
                        })
                      },
                    }),
                  )
                  : h('div', { className: 'sc-field' },
                    h('span', { className: 'sc-field-text' }, t('scheduleEvery')),
                    h('input', {
                      type: 'number', className: 'sc-num', min: 1, max: 720, value: schedule.hours,
                      'aria-label': t('scheduleHoursAria'),
                      onChange: (event) => setSchedule({ ...schedule, hours: whole(event.target.value, 1, 720, schedule.hours) }),
                    }),
                    h('span', { className: 'sc-field-unit' }, t('scheduleHoursUnit')),
                  ),

                h('div', { className: 'sc-schedule-meta' },
                  h('span', null,
                    schedule.enabled && typeof hostInfo.nextRunAt === 'number'
                      ? h('span', null,
                        h('span', { className: 'sc-dot' }),
                        t('scheduleNext', { when: when(hostInfo.nextRunAt), in: until(hostInfo.nextRunAt, t) }),
                      )
                      : t('scheduleNextNone'),
                  ),
                  h('span', { className: 'sc-hint' },
                    hostInfo.lastRun !== null && typeof hostInfo.lastRun === 'object'
                      ? t('scheduleLast', { when: when(hostInfo.lastRun.at), summary: runSummary(hostInfo.lastRun, t) })
                      : t('scheduleNever'),
                  ),
                ),
              ),
            ),

            h('section', { className: 'sc-card' },
              h('div', { className: 'sc-toolbar' },
                h('label', { className: 'sc-select-all' },
                  h('span', { className: 'sc-check' },
                    h('input', {
                      type: 'checkbox', checked: allSelected, 'aria-label': t('selectAll'),
                      onChange: toggleAll,
                    }),
                    h('span', { className: 'sc-check-box' }, h(CheckIcon, null)),
                  ),
                  h('span', null, t('selectAll')),
                ),
                h('button', {
                  type: 'button', className: 'sc-tool-btn', disabled: visible.length === 0, onClick: invert,
                }, t('invert')),
                h('button', {
                  type: 'button', className: 'sc-tool-btn', disabled: selected.size === 0,
                  onClick: () => { setRuleDriven(false); setSelected(new Set()) },
                }, t('clear')),
                h('span', { className: 'sc-spacer' }),
                metrics === 'loading' && h('span', { className: 'sc-hint' }, t('metricsLoading')),
                h('div', { className: 'sc-search-wrap' },
                  h(SearchIcon, null),
                  h('input', {
                    type: 'search', className: 'sc-search', value: search,
                    placeholder: t('search'), 'aria-label': t('search'),
                    onChange: (event) => setSearch(event.target.value),
                  }),
                ),
              ),

              // 筛选 / 排序 / 分组：只影响表格里显示哪些行与顺序，
              // 不改动上面的规则命中（命中仍按工作区 + 搜索范围计算）。
              h('div', { className: 'sc-filters' },
                h('div', { className: 'sc-chips' },
                  h('button', {
                    type: 'button', className: 'sc-chip',
                    'data-on': flags.length === 0 ? 'true' : 'false',
                    'aria-pressed': flags.length === 0,
                    onClick: () => setFlags([]),
                  }, t('groupAll')),
                  [['hit', 'filterHit'], ['pinned', 'filterPinned'], ['scheduled', 'filterScheduled'],
                    ['blank', 'filterBlank'], ['live', 'filterLive'], ['ungrouped', 'filterUngrouped']]
                    .map(([key, label]) => h('button', {
                      key, type: 'button', className: 'sc-chip',
                      'data-on': flags.includes(key) ? 'true' : 'false',
                      'aria-pressed': flags.includes(key),
                      onClick: () => setFlags(previous => (previous.includes(key)
                        ? previous.filter(one => one !== key)
                        : [...previous, key])),
                    }, t(label))),
                ),
                h('span', { className: 'sc-spacer' }),
                flags.length > 0 && h('span', { className: 'sc-hint' }, t('showing', { shown: visible.length, total: rows.length })),
                h('label', { className: 'sc-control' }, t('groupBy'),
                  h('select', {
                    className: 'sc-select sc-select-sm', value: groupBy,
                    'aria-label': t('groupBy'),
                    onChange: (event) => setGroupBy(event.target.value),
                  },
                    h('option', { value: 'none' }, t('groupNone')),
                    h('option', { value: 'workspace' }, t('groupWorkspace')),
                    h('option', { value: 'status' }, t('groupStatus')),
                  ),
                ),
                h('label', { className: 'sc-control' }, t('sortBy'),
                  h('select', {
                    className: 'sc-select sc-select-sm', value: sortKey,
                    'aria-label': t('sortBy'),
                    onChange: (event) => setSortKey(event.target.value),
                  },
                    h('option', { value: 'updated' }, t('sortUpdated')),
                    h('option', { value: 'created' }, t('sortCreated')),
                    h('option', { value: 'size' }, t('sortSize')),
                    h('option', { value: 'messages' }, t('sortMessages')),
                    h('option', { value: 'context' }, t('sortContext')),
                    h('option', { value: 'title' }, t('sortTitle')),
                  ),
                ),
                h('button', {
                  type: 'button', className: 'sc-dir',
                  title: sortAsc ? t('sortAsc') : t('sortDesc'),
                  'aria-label': sortAsc ? t('sortAsc') : t('sortDesc'),
                  onClick: () => setSortAsc(value => !value),
                }, h('span', { 'aria-hidden': 'true' }, sortAsc ? '↑' : '↓')),
              ),

              busy !== null && h('div', { className: 'sc-progress' },
                h('span', null, t('deleting', { done: busy.done, total: busy.total })),
                h('div', { className: 'sc-bar' },
                  h('div', {
                    className: 'sc-bar-fill',
                    style: { width: (busy.total === 0 ? 0 : Math.round(busy.done / busy.total * 100)) + '%' },
                  }),
                ),
              ),

              h('div', { className: 'sc-table-wrap' },
                h('table', { className: 'sc-table' },
                  h('thead', null,
                    h('tr', null,
                      h('th', { className: 'sc-cell-check' }, ''),
                      h('th', null, t('colSession')),
                      h('th', null, t('colWorkspace')),
                      h('th', null, t('colUpdated')),
                      h('th', { className: 'sc-nums' }, t('colMessages')),
                      h('th', { className: 'sc-nums' }, t('colContext')),
                      h('th', { className: 'sc-nums' }, t('colSize')),
                      h('th', null, t('colStatus')),
                      h('th', { className: 'sc-cell-actions' }, ''),
                    ),
                  ),
                  h('tbody', null,
                    visible.length === 0
                      ? h('tr', null, h('td', { colSpan: 9 },
                        h('div', { className: 'sc-empty' },
                          h(TrayIcon, null),
                          h('span', null, scanning ? t('loading') : (rows.length === 0 ? t('emptyAll') : t('emptyFiltered'))),
                        ),
                      ))
                      : groups.map(group => [
                        group.title !== null && h('tr', { key: 'group:' + group.key, className: 'sc-group-row' },
                          h('td', { colSpan: 9 },
                            h('span', null, group.title),
                            h('span', { className: 'sc-hint' },
                              t('groupCount', { count: group.rows.length, size: bytes(group.bytesTotal) })),
                          ),
                        ),
                        ...group.rows.map(rowNode),
                      ]),
                  ),
                ),
              ),
            ),

          ),
        ),

        selected.size > 0 && h('div', { className: 'sc-float' },
          h('div', { className: 'sc-float-info' },
            h('strong', null, t('selected', { count: selected.size })),
            h('span', { className: 'sc-hint' }, t('selectedSize', { size: bytes(selectedBytes) })),
          ),
          h('button', {
            type: 'button', className: 'sc-btn sc-btn-danger',
            disabled: busy !== null,
            onClick: () => setConfirming(true),
          },
            h(TrashIcon, { size: 13 }),
            t('deleteSelected'),
          ),
        ),

        notice !== null && h('div', {
          className: 'sc-toast sc-toast-' + notice.kind,
          role: 'status',
        },
          h('span', { className: 'sc-toast-dot' }),
          h('div', { className: 'sc-toast-body' },
            h('div', null, notice.text),
            notice.details.length > 0 && h('ul', { className: 'sc-toast-list' },
              notice.details.slice(0, 8).map(detail => h('li', { key: detail.id }, detail.id.slice(0, 8) + ' — ' + detail.error)),
            ),
          ),
          h('button', {
            type: 'button', className: 'sc-tool-btn', onClick: () => setNotice(null),
          }, t('dismiss')),
        ),

        (confirming || single !== null) && h('div', {
          className: 'sc-mask',
          onMouseDown: (event) => {
            if (event.target !== event.currentTarget) return
            setConfirming(false)
            setSingle(null)
          },
        },
          h('div', {
            className: 'sc-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sc-confirm-title',
          },
            h('h2', { id: 'sc-confirm-title' },
              single !== null ? t('confirmOne') : t('confirmTitle', { count: sheetRows.length })),
            h('p', { className: 'sc-sheet-body' }, t('confirmBody')),
            h('p', { className: 'sc-sheet-body', style: { marginTop: '6px' } }, t('confirmTotal', { size: bytes(sheetBytes) })),
            sheetRows.some(row => row.live) && h('p', { className: 'sc-sheet-body', style: { marginTop: '6px' } },
              t('confirmInUse', { count: sheetRows.filter(row => row.live).length })),
            h('ul', { className: 'sc-preview' },
              sheetRows.slice(0, 6).map(row => h('li', { key: row.id }, row.title || t('noTitle'))),
              sheetRows.length > 6 && h('li', { key: '__more' }, '+' + (sheetRows.length - 6)),
            ),
            h('p', { className: 'sc-warn' }, t('irreversible')),
            h('div', { className: 'sc-actions' },
              h('button', {
                type: 'button', className: 'sc-btn', ref: cancelRef,
                onClick: () => { setConfirming(false); setSingle(null) },
              }, t('cancel')),
              h('button', {
                type: 'button', className: 'sc-btn sc-btn-danger',
                onClick: () => { void removeRows(sheetRows) },
              }, t('confirm')),
            ),
          ),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-cleaner: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, CleanerPage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 60,
          label: () => t('panel'),
          locale: NS,
        }, PanelIcon))
      },
    }
  },
})

