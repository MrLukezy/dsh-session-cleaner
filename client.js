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


    function PanelIcon({ size }) {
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

    function CleanerPage(props) {
      const t = props.t
      const initialSettings = useMemo(loadSettings, [])
      const [scan, setScan] = useState({ status: 'idle', error: null })
      const [rows, setRows] = useState([])
      const [scope, setScope] = useState(initialSettings.scope)
      const [rules, setRules] = useState(initialSettings.rules)
      const [combine, setCombine] = useState(initialSettings.combine)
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
        const payload = { action: 'configure', settings: { scope, rules, combine }, schedule }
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
      }, [schedule, scope, rules, combine])

      useEffect(() => {
        try {
          window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ scope, rules, combine }))
        } catch {
          // A full or disabled storage must not break the panel.
        }
      }, [scope, rules, combine])

      useEffect(() => {
        if (!confirming) return undefined
        const onKey = (event) => { if (event.key === 'Escape') setConfirming(false) }
        window.addEventListener('keydown', onKey)
        if (cancelRef.current) cancelRef.current.focus()
        return () => { window.removeEventListener('keydown', onKey) }
      }, [confirming])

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
        return [...byCwd.values()].sort((left, right) => right.count - left.count)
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

      const hits = useMemo(() => {
        const matched = new Map()
        if (activeRules.length === 0) return matched
        const now = Date.now()
        const ranked = [...scoped].sort((left, right) => (right.updatedAt || 0) - (left.updatedAt || 0))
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
      }, [scoped, rules, combine])

      const ruleSignature = JSON.stringify({ rules, combine, scope })

      useEffect(() => { setRuleDriven(true) }, [ruleSignature])

      useEffect(() => {
        if (!ruleDriven) return
        setSelected(new Set(hits.keys()))
      }, [hits, ruleDriven])

      const selectedRows = useMemo(() => rows.filter(row => selected.has(row.id)), [rows, selected])
      const selectedBytes = selectedRows.reduce((sum, row) => sum + (typeof row.sizeBytes === 'number' ? row.sizeBytes : 0), 0)
      const allSelected = scoped.length > 0 && scoped.every(row => selected.has(row.id))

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
            for (const row of scoped) next.delete(row.id)
          } else {
            for (const row of scoped) next.add(row.id)
          }
          return next
        })
      }

      function invert() {
        setRuleDriven(false)
        setSelected((previous) => {
          const next = new Set(previous)
          for (const row of scoped) {
            if (next.has(row.id)) next.delete(row.id)
            else next.add(row.id)
          }
          return next
        })
      }

      async function removeSelected() {
        const targets = selectedRows
        if (targets.length === 0) return
        setConfirming(false)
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
        setSelected(new Set())
        setNotice({
          kind: failed.size > 0 ? 'warn' : 'ok',
          text: failed.size > 0
            ? t('deletedPartial', { ok: removed.length, failed: failed.size })
            : t('deleted', { count: removed.length, size: bytes(freed) }),
          details: [...failed.entries()].map(([id, error]) => ({ id, error })),
        })
      }

      const scopeTitle = (key) => {
        const entry = workspaces.find(item => item.key === key)
        if (!entry) return t('noWorkspace')
        return entry.title || basename(key) || t('noWorkspace')
      }

      const scanning = scan.status === 'scanning'
      const ruleProgress = metrics === 'loading'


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
                  workspaces.map(entry => h('option', { key: entry.key || 'none', value: entry.key },
                    (entry.title || basename(entry.key) || t('noWorkspace')) + ' · ' + entry.count,
                  )),
                ),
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
                  type: 'button', className: 'sc-tool-btn', disabled: scoped.length === 0, onClick: invert,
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
                    ),
                  ),
                  h('tbody', null,
                    scoped.length === 0
                      ? h('tr', null, h('td', { colSpan: 8 },
                        h('div', { className: 'sc-empty' },
                          h(TrayIcon, null),
                          h('span', null, scanning ? t('loading') : (rows.length === 0 ? t('emptyAll') : t('emptyFiltered'))),
                        ),
                      ))
                      : scoped.map((row) => h('tr', {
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
                        h('td', null, h('span', { className: 'sc-nowrap' }, row.workspace || basename(row.cwd) || '—')),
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
                            row.blank && h('span', { className: 'sc-badge' }, t('badgeBlank')),
                            row.subagent && h('span', { className: 'sc-badge sc-badge-warn' }, t('badgeSubagent')),
                            !row.blank && !row.running && !row.live && !row.subagent && row.forked && h('span', { className: 'sc-badge' }, t('badgeForked')),
                          ),
                        ),
                      )),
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
            h(PanelIcon, { size: 13 }),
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

        confirming && h('div', {
          className: 'sc-mask',
          onMouseDown: (event) => { if (event.target === event.currentTarget) setConfirming(false) },
        },
          h('div', {
            className: 'sc-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sc-confirm-title',
          },
            h('h2', { id: 'sc-confirm-title' }, t('confirmTitle', { count: selectedRows.length })),
            h('p', { className: 'sc-sheet-body' }, t('confirmBody')),
            h('p', { className: 'sc-sheet-body', style: { marginTop: '6px' } }, t('confirmTotal', { size: bytes(selectedBytes) })),
            selectedRows.some(row => row.live) && h('p', { className: 'sc-sheet-body', style: { marginTop: '6px' } },
              t('confirmInUse', { count: selectedRows.filter(row => row.live).length })),
            h('ul', { className: 'sc-preview' },
              selectedRows.slice(0, 6).map(row => h('li', { key: row.id }, row.title || t('noTitle'))),
              selectedRows.length > 6 && h('li', { key: '__more' }, '+' + (selectedRows.length - 6)),
            ),
            h('p', { className: 'sc-warn' }, t('irreversible')),
            h('div', { className: 'sc-actions' },
              h('button', {
                type: 'button', className: 'sc-btn', ref: cancelRef,
                onClick: () => setConfirming(false),
              }, t('cancel')),
              h('button', {
                type: 'button', className: 'sc-btn sc-btn-danger',
                onClick: () => { void removeSelected() },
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

