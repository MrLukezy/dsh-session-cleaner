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
.sc-page { position: relative; box-sizing: border-box; height: 100%; min-height: 0; display: flex; flex-direction: column; color: var(--dsw-alias-label-primary); }
.sc-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 28px 32px 40px; }
.sc-inner { max-width: 1080px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
.sc-head { display: flex; align-items: flex-start; gap: 16px; }
.sc-head-text { flex: 1 1 auto; min-width: 0; }
.sc-title { margin: 0; font-size: 19px; line-height: 1.4; font-weight: 600; }
.sc-sub { margin: 6px 0 0; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); max-width: 720px; }
.sc-head-actions { display: flex; gap: 8px; flex: 0 0 auto; }
.sc-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 16px 18px; }
.sc-card-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 12px; }
.sc-card-title { margin: 0; font-size: 14px; font-weight: 600; }
.sc-hint { font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-tertiary); }
.sc-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sc-rules { display: flex; flex-direction: column; gap: 10px; }
.sc-rule { display: flex; align-items: center; gap: 8px; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); padding: 6px 8px; border-radius: 8px; }
.sc-rule-on { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.sc-rule input[type='checkbox'] { width: 15px; height: 15px; accent-color: var(--dsw-alias-brand-primary); }
.sc-num { width: 88px; box-sizing: border-box; padding: 4px 8px; font: inherit; font-size: 13px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; }
.sc-num:disabled { opacity: 0.45; }
.sc-num:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.sc-unit { font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.sc-seg { display: inline-flex; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; overflow: hidden; }
.sc-seg button { font: inherit; font-size: 12px; line-height: 1; padding: 7px 12px; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.sc-seg button[data-on='true'] { background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); }
.sc-select { max-width: 420px; box-sizing: border-box; padding: 6px 28px 6px 10px; font: inherit; font-size: 13px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; }
.sc-select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.sc-btn { font: inherit; font-size: 12.5px; line-height: 1; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; }
.sc-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-3); }
.sc-btn:disabled { opacity: 0.45; cursor: default; }
.sc-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.sc-btn-ghost { border-color: transparent; background: transparent; color: var(--dsw-alias-label-secondary); }
.sc-btn-ghost:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.sc-btn-danger { border-color: transparent; background: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-label-on-color); }
.sc-btn-danger:hover:not(:disabled) { background: var(--dsw-alias-state-error-secondary); }
.sc-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
.sc-spacer { flex: 1 1 auto; }
.sc-search { width: 240px; box-sizing: border-box; padding: 7px 10px; font: inherit; font-size: 12.5px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; }
.sc-search:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.sc-table-wrap { overflow-x: auto; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; }
.sc-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.sc-table th { position: sticky; top: 0; z-index: 1; text-align: left; font-weight: 500; font-size: 11.5px; letter-spacing: 0.02em; color: var(--dsw-alias-label-tertiary); background: var(--dsw-alias-bg-layer-2); padding: 9px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); white-space: nowrap; }
.sc-table td { padding: 9px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: middle; }
.sc-table tr:last-child td { border-bottom: 0; }
.sc-table tbody tr:hover { background: var(--dsw-alias-bg-layer-2); }
.sc-sel { background: var(--dsw-alias-bg-multi-select); }
.sc-cell-check { width: 34px; }
.sc-cell-check input { width: 15px; height: 15px; accent-color: var(--dsw-alias-brand-primary); }
.sc-cell-title { min-width: 220px; max-width: 420px; }
.sc-session-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); }
.sc-session-id { margin-top: 2px; font-size: 11px; font-family: var(--dsw-font-mono, ui-monospace, monospace); color: var(--dsw-alias-label-tertiary); }
.sc-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.sc-nowrap { white-space: nowrap; }
.sc-muted { color: var(--dsw-alias-label-tertiary); }
.sc-nums { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.sc-badges { display: flex; gap: 4px; flex-wrap: wrap; }
.sc-badge { display: inline-block; padding: 2px 6px; border-radius: 999px; font-size: 10.5px; line-height: 1.4; border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.sc-badge-run { border-color: transparent; background: var(--dsw-alias-state-success-secondary); color: var(--dsw-alias-state-success-primary); }
.sc-badge-warn { border-color: transparent; background: var(--dsw-alias-state-warn-secondary); color: var(--dsw-alias-state-warn-primary); }
.sc-empty { padding: 28px 12px; text-align: center; color: var(--dsw-alias-label-tertiary); font-size: 13px; }
.sc-schedule { display: flex; flex-direction: column; gap: 10px; }
.sc-schedule-body { display: flex; flex-direction: column; gap: 8px; padding-left: 24px; }
.sc-schedule-row { display: flex; align-items: center; gap: 8px; font-size: 13px; flex-wrap: wrap; }
.sc-schedule-meta { display: flex; flex-direction: column; gap: 2px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); padding-left: 24px; }
.sc-choice { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
.sc-choice input { margin: 0; }
.sc-num { width: 66px; }
.sc-time { width: 96px; font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.sc-num, .sc-time {
  box-sizing: border-box; padding: 5px 8px; border-radius: 7px; font-size: 13px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
}
.sc-num:focus, .sc-time:focus { outline: 2px solid var(--dsw-alias-border-accent); outline-offset: 1px; }
.sc-footer { flex: 0 0 auto; background: var(--dsw-alias-bg-layer-2); border-top: 1px solid var(--dsw-alias-border-l1); }
.sc-footer-inner { max-width: 1080px; margin: 0 auto; display: flex; align-items: center; gap: 12px; padding: 12px 32px; }
.sc-footer-info { flex: 1 1 auto; display: flex; align-items: baseline; gap: 10px; font-size: 13px; }
.sc-footer-info strong { font-weight: 600; }
.sc-alert { display: flex; align-items: flex-start; gap: 12px; padding: 11px 14px; border-radius: 10px; font-size: 12.5px; line-height: 1.6; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.sc-alert-error { border-color: var(--dsw-alias-state-error-secondary); background: var(--dsw-alias-state-error-secondary); color: var(--dsw-alias-label-primary); }
.sc-alert-warn { border-color: var(--dsw-alias-state-warn-secondary); }
.sc-alert-ok { border-color: var(--dsw-alias-state-success-secondary); }
.sc-alert-text { flex: 1 1 auto; }
.sc-alert-list { margin: 6px 0 0; padding-left: 18px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.sc-progress { display: flex; align-items: center; gap: 10px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.sc-bar { position: relative; flex: 1 1 auto; height: 4px; border-radius: 2px; background: var(--dsw-alias-bg-layer-3); overflow: hidden; min-width: 120px; }
.sc-bar-fill { position: absolute; inset: 0 auto 0 0; background: var(--dsw-alias-brand-primary); transition: width 120ms linear; }
.sc-mask { position: fixed; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; padding: 24px; background: var(--dsw-alias-bg-mask-2); }
.sc-modal { width: min(520px, 100%); box-sizing: border-box; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; padding: 20px 22px; box-shadow: 0 18px 48px var(--dsw-alias-bg-mask-1); }
.sc-modal h2 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
.sc-modal-body { margin: 0; font-size: 13px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.sc-preview { margin: 10px 0 0; padding-left: 18px; font-size: 12px; line-height: 1.7; color: var(--dsw-alias-label-secondary); max-height: 132px; overflow-y: auto; }
.sc-warn { margin-top: 12px; font-size: 12px; font-weight: 500; color: var(--dsw-alias-state-error-primary); }
.sc-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
`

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

      return h('div', { className: 'sc-page' },
        h('style', null, CSS),
        h('div', { className: 'sc-scroll' },
          h('div', { className: 'sc-inner' },
          h('header', { className: 'sc-head' },
            h('div', { className: 'sc-head-text' },
              h('h1', { className: 'sc-title' }, t('title')),
              h('p', { className: 'sc-sub' }, t('subtitle')),
            ),
            h('div', { className: 'sc-head-actions' },
              h('button', {
                type: 'button', className: 'sc-btn', disabled: scanning || busy !== null,
                onClick: () => { void runScan() },
              }, scanning ? t('scanning') : t('refresh')),
            ),
          ),

          scan.status === 'error' && h('div', { className: 'sc-alert sc-alert-error' },
            h('div', { className: 'sc-alert-text' }, t('scanFailed') + ': ' + scan.error),
            h('button', { type: 'button', className: 'sc-btn sc-btn-ghost', onClick: () => { void runScan() } }, t('refresh')),
          ),

          notice !== null && h('div', { className: 'sc-alert sc-alert-' + notice.kind },
            h('div', { className: 'sc-alert-text' },
              h('div', null, notice.text),
              notice.details.length > 0 && h('ul', { className: 'sc-alert-list' },
                notice.details.slice(0, 8).map(detail => h('li', { key: detail.id }, detail.id.slice(0, 8) + ' — ' + detail.error)),
              ),
            ),
            h('button', { type: 'button', className: 'sc-btn sc-btn-ghost', onClick: () => setNotice(null) }, t('dismiss')),
          ),

          busy !== null && h('div', { className: 'sc-alert' },
            h('div', { className: 'sc-progress' },
              h('span', null, t('deleting', { done: busy.done, total: busy.total })),
              h('div', { className: 'sc-bar' },
                h('div', { className: 'sc-bar-fill', style: { width: (busy.total === 0 ? 0 : Math.round(busy.done / busy.total * 100)) + '%' } }),
              ),
            ),
          ),

          h('section', { className: 'sc-card' },
            h('div', { className: 'sc-card-head' },
              h('h2', { className: 'sc-card-title' }, t('workspace')),
              h('span', { className: 'sc-hint' }, rows.length > 0 ? rows.length + ' sessions' : ''),
            ),
            h('div', { className: 'sc-row' },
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
              h('span', { className: 'sc-hint' }, scope === 'all' ? '' : scope),
            ),
          ),

          h('section', { className: 'sc-card' },
            h('div', { className: 'sc-card-head' },
              h('h2', { className: 'sc-card-title' }, t('rules')),
              h('span', { className: 'sc-hint' }, t('rulesHint')),
            ),
            h('div', { className: 'sc-rules' },
              h('label', { className: 'sc-rule' + (rules.age.on ? ' sc-rule-on' : '') },
                h('input', {
                  type: 'checkbox', checked: rules.age.on,
                  onChange: (event) => setRule('age', { on: event.target.checked }),
                }),
                h('span', null, t('ruleAgePrefix')),
                h('input', {
                  type: 'number', className: 'sc-num', min: 1, max: 3650, value: rules.age.days,
                  disabled: !rules.age.on,
                  'aria-label': t('ruleAgePrefix'),
                  onChange: (event) => setRule('age', { days: clamp(event.target.value, rules.age.days, 1, 3650) }),
                }),
                h('span', { className: 'sc-unit' }, t('ruleAgeSuffix')),
              ),
              h('label', { className: 'sc-rule' + (rules.keep.on ? ' sc-rule-on' : '') },
                h('input', {
                  type: 'checkbox', checked: rules.keep.on,
                  onChange: (event) => setRule('keep', { on: event.target.checked }),
                }),
                h('span', null, t('ruleKeepPrefix')),
                h('input', {
                  type: 'number', className: 'sc-num', min: 1, max: 100000, value: rules.keep.count,
                  disabled: !rules.keep.on,
                  'aria-label': t('ruleKeepPrefix'),
                  onChange: (event) => setRule('keep', { count: clamp(event.target.value, rules.keep.count, 1, 100_000) }),
                }),
                h('span', { className: 'sc-unit' }, t('ruleKeepSuffix')),
              ),
              h('label', { className: 'sc-rule' + (rules.context.on ? ' sc-rule-on' : '') },
                h('input', {
                  type: 'checkbox', checked: rules.context.on,
                  onChange: (event) => setRule('context', { on: event.target.checked }),
                }),
                h('span', null, t('ruleContextPrefix')),
                h('input', {
                  type: 'number', className: 'sc-num', min: 1000, max: 10000000, step: 1000, value: rules.context.tokens,
                  disabled: !rules.context.on,
                  'aria-label': t('ruleContextPrefix'),
                  onChange: (event) => setRule('context', { tokens: clamp(event.target.value, rules.context.tokens, 1000, 10_000_000) }),
                }),
                h('span', { className: 'sc-unit' }, t('ruleContextSuffix')),
                rules.context.on && ruleProgress && h('span', { className: 'sc-unit' }, '· ' + t('metricsLoading')),
              ),
              h('label', { className: 'sc-rule' + (rules.blank.on ? ' sc-rule-on' : '') },
                h('input', {
                  type: 'checkbox', checked: rules.blank.on,
                  onChange: (event) => setRule('blank', { on: event.target.checked }),
                }),
                h('span', null, t('ruleBlank')),
              ),
            ),
            h('div', { className: 'sc-row', style: { marginTop: '12px' } },
              h('span', { className: 'sc-hint' }, t('combine')),
              h('div', { className: 'sc-seg' },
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
            h('div', { className: 'sc-schedule' },
              h('label', { className: 'sc-rule', style: { padding: 0 } },
                h('input', {
                  type: 'checkbox',
                  checked: schedule !== null && schedule.enabled === true,
                  disabled: schedule === null,
                  onChange: (event) => {
                    if (schedule === null) return
                    setSchedule({ ...schedule, enabled: event.target.checked })
                  },
                }),
                h('span', null, t('scheduleEnable')),
              ),

              schedule !== null && schedule.enabled && h('div', { className: 'sc-schedule-body' },
                h('div', { className: 'sc-schedule-row' },
                  h('label', { className: 'sc-choice' },
                    h('input', {
                      type: 'radio', name: 'sc-schedule-mode', checked: schedule.mode === 'days',
                      onChange: () => setSchedule({ ...schedule, mode: 'days' }),
                    }),
                    h('span', null, t('scheduleEvery')),
                  ),
                  h('input', {
                    type: 'number', className: 'sc-num', min: 1, max: 365, value: schedule.days,
                    'aria-label': t('scheduleDaysAria'),
                    onChange: (event) => setSchedule({ ...schedule, days: whole(event.target.value, 1, 365, schedule.days) }),
                  }),
                  h('span', { className: 'sc-hint' }, t('scheduleDaysUnit')),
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
                ),

                h('div', { className: 'sc-schedule-row' },
                  h('label', { className: 'sc-choice' },
                    h('input', {
                      type: 'radio', name: 'sc-schedule-mode', checked: schedule.mode === 'hours',
                      onChange: () => setSchedule({ ...schedule, mode: 'hours' }),
                    }),
                    h('span', null, t('scheduleEvery')),
                  ),
                  h('input', {
                    type: 'number', className: 'sc-num', min: 1, max: 720, value: schedule.hours,
                    'aria-label': t('scheduleHoursAria'),
                    onChange: (event) => setSchedule({ ...schedule, hours: whole(event.target.value, 1, 720, schedule.hours) }),
                  }),
                  h('span', { className: 'sc-hint' }, t('scheduleHoursUnit')),
                ),
              ),

              h('div', { className: 'sc-schedule-meta' },
                h('span', null, schedule !== null && schedule.enabled && typeof hostInfo.nextRunAt === 'number'
                  ? t('scheduleNext', { when: when(hostInfo.nextRunAt), in: until(hostInfo.nextRunAt, t) })
                  : t('scheduleNextNone')),
                h('span', { className: 'sc-hint' }, hostInfo.lastRun !== null && typeof hostInfo.lastRun === 'object'
                  ? t('scheduleLast', { when: when(hostInfo.lastRun.at), summary: runSummary(hostInfo.lastRun, t) })
                  : t('scheduleNever')),
              ),
            ),
          ),

          h('section', { className: 'sc-card' },
            h('div', { className: 'sc-toolbar' },
              h('label', { className: 'sc-rule', style: { padding: 0 } },
                h('input', { type: 'checkbox', checked: allSelected, onChange: toggleAll }),
                h('span', null, t('selectAll')),
              ),
              h('button', { type: 'button', className: 'sc-btn sc-btn-ghost', disabled: scoped.length === 0, onClick: invert }, t('invert')),
              h('button', { type: 'button', className: 'sc-btn sc-btn-ghost', disabled: selected.size === 0, onClick: () => { setRuleDriven(false); setSelected(new Set()) } }, t('clear')),
              h('span', { className: 'sc-spacer' }),
              metrics === 'loading' && h('span', { className: 'sc-hint' }, t('metricsLoading')),
              h('input', {
                type: 'search', className: 'sc-search', value: search,
                placeholder: t('search'), 'aria-label': t('search'),
                onChange: (event) => setSearch(event.target.value),
              }),
            ),
            h('div', { className: 'sc-table-wrap' },
              h('table', { className: 'sc-table' },
                h('thead', null,
                  h('tr', null,
                    h('th', { className: 'sc-cell-check' }, h('span', { className: 'sc-muted' }, '')),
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
                    ? h('tr', null, h('td', { colSpan: 8, className: 'sc-empty' }, scanning ? t('loading') : (rows.length === 0 ? t('emptyAll') : t('emptyFiltered'))))
                    : scoped.map((row) => h('tr', {
                      key: row.id,
                      className: selected.has(row.id) ? 'sc-sel' : undefined,
                    },
                      h('td', { className: 'sc-cell-check' },
                        h('input', {
                          type: 'checkbox', checked: selected.has(row.id),
                          'aria-label': row.title || row.id,
                          onChange: () => toggleRow(row.id),
                        }),
                      ),
                      h('td', { className: 'sc-cell-title' },
                        h('div', { className: 'sc-session-title', title: row.title || row.id }, row.title || t('noTitle')),
                        h('div', { className: 'sc-session-id' }, row.id.slice(0, 8)),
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

        selected.size > 0 && h('div', { className: 'sc-footer' },
          h('div', { className: 'sc-footer-inner' },
            h('div', { className: 'sc-footer-info' },
              h('strong', null, t('selected', { count: selected.size })),
              h('span', { className: 'sc-hint' }, t('selectedSize', { size: bytes(selectedBytes) })),
            ),
            h('button', {
              type: 'button', className: 'sc-btn sc-btn-danger',
              disabled: busy !== null,
              onClick: () => setConfirming(true),
            }, t('deleteSelected')),
          ),
        ),

        confirming && h('div', {
          className: 'sc-mask',
          onMouseDown: (event) => { if (event.target === event.currentTarget) setConfirming(false) },
        },
          h('div', { className: 'sc-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sc-confirm-title' },
            h('h2', { id: 'sc-confirm-title' }, t('confirmTitle', { count: selectedRows.length })),
            h('p', { className: 'sc-modal-body' }, t('confirmBody')),
            h('p', { className: 'sc-modal-body', style: { marginTop: '6px' } }, t('confirmTotal', { size: bytes(selectedBytes) })),
            selectedRows.some(row => row.live) && h('p', { className: 'sc-modal-body', style: { marginTop: '6px' } },
              t('confirmInUse', { count: selectedRows.filter(row => row.live).length })),
            h('ul', { className: 'sc-preview' },
              selectedRows.slice(0, 6).map(row => h('li', { key: row.id }, row.title || t('noTitle'))),
              selectedRows.length > 6 && h('li', { key: '__more' }, '+' + (selectedRows.length - 6)),
            ),
            h('p', { className: 'sc-warn' }, t('irreversible')),
            h('div', { className: 'sc-modal-actions' },
              h('button', {
                type: 'button', className: 'sc-btn', ref: cancelRef,
                onClick: () => setConfirming(false),
              }, t('cancel')),
              h('button', { type: 'button', className: 'sc-btn sc-btn-danger', onClick: () => { void removeSelected() } }, t('confirm')),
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