/**
 * Host half of `dsh-session-cleaner`.
 *
 * Scans the stored session corpus (headers, sizes, titles) and deletes the
 * artifact directories of the Sessions the user selected in the browser panel.
 * The browser reaches it through one authenticated exact Fetch route; the
 * Connection service performs the browser-token check before this handler runs,
 * and exact routes only admit the owner Peer.
 *
 * Deletion is deliberately narrow: the backend's own `location` names the
 * Session's artifact, and only a directory containing nothing but
 * `*.jsonl` / `*.jsonl.zstd` logs plus `session.lock` is removed. Live
 * Sessions (attached to the running Host) are always refused.
 */

import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Services required before the route can serve anything. */
export const inject = ['connection', 'sessionPersistence', 'sessions']

/** Exact route below `/api`; browser code calls it with a relative `api/...` URL. */
export const ROUTE = '/api/session-cleanup'

/** Files a session artifact directory may contain before it counts as safe to remove. */
const SESSION_DIR_FILE = /^(session\.lock|session(\.v\d+)?\.jsonl(\.zstd)?)$/

/** Maximum Sessions one delete request may name. */
const DELETE_LIMIT = 500

/** Maximum Sessions one metrics request may name. */
const METRICS_LIMIT = 500

/** Concurrent cold-log reads while computing context statistics. */
const METRICS_CONCURRENCY = 3

/** Cached metric blocks kept per Host process. */
const METRICS_CACHE_LIMIT = 400

/** Longest derived title kept for display. */
const TITLE_LIMIT = 80

/** How often the Host checks whether the stored schedule is due. */
const SCHEDULE_TICK_MS = 20_000

/** Stored schedule document version. */
const SCHEDULE_VERSION = 1

/** Rules and scope used when the Host has not stored a configuration yet. */
const DEFAULT_SETTINGS = {
  scope: 'all',
  combine: 'any',
  // Protected kinds are kept unless the panel asks for them explicitly.
  include: { pinned: false, scheduled: false },
  rules: {
    age: { on: false, days: 30 },
    keep: { on: false, count: 20 },
    context: { on: false, tokens: 100_000 },
    blank: { on: false },
  },
}

/** Timing used when the Host has not stored a configuration yet. */
const DEFAULT_SCHEDULE = { enabled: false, mode: 'days', days: 1, hour: 3, minute: 0, hours: 24 }

/** @param {unknown} value */
function clampInt(value, minimum, maximum, fallback) {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(maximum, Math.max(minimum, Math.round(parsed)))
}

/**
 * Grep-free normalization of the panel configuration sent by the browser.
 * @param {unknown} input
 * @param {typeof DEFAULT_SETTINGS} [fallback]
 */
function normalizeSettings(input, fallback = DEFAULT_SETTINGS) {
  const source = input !== null && typeof input === 'object' ? input : {}
  const rules = source.rules !== null && typeof source.rules === 'object' ? source.rules : {}
  const rule = key => (rules[key] !== null && typeof rules[key] === 'object' ? rules[key] : {})
  const include = source.include !== null && typeof source.include === 'object' ? source.include : {}
  return {
    scope: typeof source.scope === 'string' ? source.scope : fallback.scope,
    combine: source.combine === 'all' ? 'all' : source.combine === 'any' ? 'any' : fallback.combine,
    include: {
      pinned: typeof include.pinned === 'boolean' ? include.pinned : fallback.include.pinned,
      scheduled: typeof include.scheduled === 'boolean' ? include.scheduled : fallback.include.scheduled,
    },
    rules: {
      age: { on: rule('age').on === true, days: clampInt(rule('age').days, 0, 3650, fallback.rules.age.days) },
      keep: { on: rule('keep').on === true, count: clampInt(rule('keep').count, 0, 100_000, fallback.rules.keep.count) },
      context: { on: rule('context').on === true, tokens: clampInt(rule('context').tokens, 0, 10_000_000, fallback.rules.context.tokens) },
      blank: { on: rule('blank').on === true },
    },
  }
}

/**
 * Normalize the timing part of the panel configuration.
 * @param {unknown} input
 * @param {typeof DEFAULT_SCHEDULE} [fallback]
 */
function normalizeSchedule(input, fallback = DEFAULT_SCHEDULE) {
  const source = input !== null && typeof input === 'object' ? input : {}
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : fallback.enabled,
    mode: source.mode === 'hours' ? 'hours' : source.mode === 'days' ? 'days' : fallback.mode,
    days: clampInt(source.days, 1, 365, fallback.days),
    hour: clampInt(source.hour, 0, 23, fallback.hour),
    minute: clampInt(source.minute, 0, 59, fallback.minute),
    hours: clampInt(source.hours, 1, 720, fallback.hours),
  }
}

/**
 * First scheduled instant strictly after `base`: the next `days`-cadence slot
 * at `hour:minute`, or the next `hours` step.
 * @param {{ mode: 'days' | 'hours', days: number, hour: number, minute: number, hours: number }} schedule
 * @param {number} base
 * @returns {number}
 */
export function nextSlotAfter(schedule, base) {
  if (schedule.mode === 'hours') {
    return base + Math.max(1, Math.round(schedule.hours)) * 3_600_000
  }
  const step = Math.max(1, Math.round(schedule.days))
  const hour = clampInt(schedule.hour, 0, 23, 0)
  const minute = clampInt(schedule.minute, 0, 59, 0)
  const atTime = (date) => {
    const copy = new Date(date)
    copy.setHours(hour, minute, 0, 0)
    return copy.getTime()
  }
  const today = atTime(base)
  if (today > base) return today
  const cursor = new Date(base)
  cursor.setDate(cursor.getDate() + step)
  return atTime(cursor)
}

/**
 * First scheduled instant after `now`, used for display after missed windows.
 * @param {{ mode: 'days' | 'hours', days: number, hour: number, minute: number, hours: number }} schedule
 * @param {number} anchor
 * @param {number} now
 * @returns {number}
 */
export function nextSlotAfterNow(schedule, anchor, now) {
  let slot = nextSlotAfter(schedule, Number.isFinite(anchor) && anchor > 0 ? anchor : now)
  let guard = 0
  while (slot <= now && guard < 10_000) {
    slot = nextSlotAfter(schedule, slot)
    guard += 1
  }
  return slot
}

/** `~/.dsh` for this installation, honouring an explicit Harness home. */
function harnessHome() {
  const configured = process.env.DSH_HOME
  if (typeof configured === 'string' && configured.length > 0) return configured
  return join(homedir(), '.dsh')
}

/** Absolute path of the stored schedule document. */
function scheduleFile() {
  return join(harnessHome(), 'storages', 'dsh-session-cleaner', 'schedule.json')
}

/** @param {unknown} error */
function messageOf(error) {
  if (error instanceof Error) return error.message
  return String(error)
}

/** @param {unknown} value */
function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * First plain-text block of a user message, collapsed for use as a title.
 * @param {unknown} content - recorded content blocks.
 * @returns {string | undefined}
 */
function firstText(content) {
  if (!Array.isArray(content)) return undefined
  for (const block of content) {
    if (block === null || typeof block !== 'object') continue
    if (block.type !== 'text' || typeof block.text !== 'string') continue
    const text = block.text.replace(/\s+/g, ' ').trim()
    if (text.length > 0) return text.length > TITLE_LIMIT ? `${text.slice(0, TITLE_LIMIT)}…` : text
  }
  return undefined
}

/**
 * Run `worker` over `items` with a bounded number of in-flight tasks.
 * @template T, R
 * @param {readonly T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<R>} worker
 * @returns {Promise<void>}
 */
async function eachLimit(items, limit, worker) {
  let next = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = next++
      if (index >= items.length) return
      await worker(items[index])
    }
  })
  await Promise.all(runners)
}

/** JSON response helper for the exact route. */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

/**
 * Build the Host-side cleaner: one scan source, one metrics source, one
 * destructive operation, all behind the batch request surface.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
function createCleaner(ctx) {
  /** @type {Map<string, object>} */
  const metricsCache = new Map()

  /** Sessions the user pinned in the sidebar; the registry owns the order. */
  function pinnedSessionIds() {
    const ids = new Set()
    const registry = ctx.get('workspaceRegistry')
    const pinned = registry?.pinnedSessionIds
    if (pinned === undefined || pinned === null) return ids
    for (const id of Array.from(pinned)) {
      if (typeof id === 'string') ids.add(id)
    }
    return ids
  }

  /**
   * Sessions a Schedule task delivers to, or was created by one. The schedule
   * service is optional: without it every Session counts as unbound.
   */
  async function scheduledSessionIds() {
    const ids = new Set()
    const service = ctx.get('schedule')
    if (service === undefined || service === null) return ids
    /** @type {unknown[]} */
    let tasks = []
    try {
      if (typeof service.catalog === 'function') {
        tasks = (await service.catalog()) ?? []
      } else if (typeof service.list === 'function') {
        const page = await service.list({ limit: 500, offset: 0 })
        tasks = Array.isArray(page) ? page : page?.items ?? []
      }
    } catch {
      // An unreadable task table must not block a scan.
      return ids
    }
    for (const task of Array.isArray(tasks) ? tasks : []) {
      const target = task?.target
      if (target?.kind === 'session' && typeof target.sessionId === 'string') ids.add(target.sessionId)
      if (typeof task?.lastDelivery?.targetSessionId === 'string') ids.add(task.lastDelivery.targetSessionId)
      for (const id of Array.isArray(task?.involvedSessionIds) ? task.involvedSessionIds : []) {
        if (typeof id === 'string') ids.add(id)
      }
    }
    return ids
  }

  /**
   * Cheap listing: headers, on-disk sizes, and the title/summary hints the
   * Session list already maintains. Never reads a log body.
   */
  async function scan() {
    const snapshots = await ctx.sessionPersistence.list()
    const registry = ctx.get('workspaceRegistry')
    /** @type {{ cwd: string, title: string }[]} */
    const workspaces = []
    if (registry !== undefined && typeof registry.list === 'function') {
      for (const workspace of registry.list()) {
        workspaces.push({ cwd: workspace.path, title: workspace.title })
      }
    }
    const titleByPath = new Map(workspaces.map(entry => [entry.cwd.toLowerCase(), entry.title]))
    const pinned = pinnedSessionIds()
    const scheduled = await scheduledSessionIds()

    /** @type {Map<string, object>} */
    const listRows = new Map()
    const controller = ctx.get('sessionController')
    if (controller !== undefined && typeof controller.list === 'function') {
      try {
        const value = await controller.list({}, AbortSignal.timeout(20_000))
        for (const item of value?.items ?? []) listRows.set(item.sessionId, item)
      } catch {
        // The list projection is an optimization: fall back to persistence metadata.
      }
    }

    const sessions = []
    for (const snapshot of snapshots) {
      const header = snapshot.header
      const id = header.id
      const row = listRows.get(id)
      const live = ctx.sessions.get(id) !== undefined
      const agents = ctx.get('agents')
      const agent = agents !== undefined && typeof agents.get === 'function' ? agents.get(id) : undefined
      const rawTitle = row?.projections?.values?.title
      const title = typeof rawTitle === 'string' && rawTitle.trim().length > 0 ? rawTitle.trim() : undefined
      sessions.push({
        id,
        cwd: typeof header.cwd === 'string' ? header.cwd : null,
        createdAt: finite(header.createdAt) ?? null,
        updatedAt: finite(row?.updatedAt) ?? null,
        blank: row?.blank === true,
        live,
        running: agent?.status === 'running',
        subagent: header.origin === 'subagent' || typeof header.parentSession === 'string',
        forked: header.isSeeded === true,
        pinned: pinned.has(id),
        scheduled: scheduled.has(id),
        title: title ?? null,
        sizeBytes: finite(snapshot.sizeBytes) ?? null,
        eventCount: finite(snapshot.eventCount) ?? null,
        tokens: null,
        messages: null,
        metrics: 'pending',
        workspace: typeof header.cwd === 'string' ? titleByPath.get(header.cwd.toLowerCase()) ?? null : null,
      })
    }

    const groups = new Map()
    for (const session of sessions) {
      const key = session.cwd ?? ''
      const group = groups.get(key) ?? { cwd: key === '' ? null : key, title: session.workspace, count: 0, bytes: 0 }
      group.count += 1
      group.bytes += session.sizeBytes ?? 0
      groups.set(key, group)
    }
    for (const [key, group] of groups) {
      if (group.title === null || group.title === undefined) {
        const fallback = key === '' ? null : titleByPath.get(key.toLowerCase())
        group.title = fallback ?? (key === '' ? null : key)
      }
    }

    return {
      sessions,
      workspaces: [...groups.values()].sort((left, right) => (right.count - left.count)),
    }
  }

  /**
   * One cold-log read: message count and the high-water context size the
   * provider actually charged (input + output tokens of the largest step).
   * @param {string} id
   */
  async function metricsFor(id) {
    const snapshot = await ctx.sessionPersistence.stat(id)
    if (snapshot === undefined) throw new Error('session is not stored')
    const cacheKey = `${id}|${String(snapshot.revision)}|${String(snapshot.eventCount ?? '')}`
    const cached = metricsCache.get(cacheKey)
    if (cached !== undefined) return cached

    let messages = 0
    let tokens = null
    let lastAt = finite(snapshot.header.createdAt) ?? null
    let title
    const handle = await ctx.sessionPersistence.open(id, 'read')
    try {
      const { events } = await handle.read()
      for (const event of events) {
        if (typeof event.time === 'number' && (lastAt === null || event.time > lastAt)) lastAt = event.time
        if (event.type === 'user/message') {
          messages += 1
          if (title === undefined && event.data?.source?.kind === 'user') title = firstText(event.data.content)
        } else if (event.type === 'assistant/message') {
          messages += 1
          const usage = event.data?.usage
          const input = finite(usage?.inputTokens)
          if (input !== undefined) {
            const total = input + (finite(usage?.outputTokens) ?? 0)
            if (tokens === null || total > tokens) tokens = total
          }
        }
      }
    } finally {
      await handle.close()
    }

    const value = { messages, tokens, updatedAt: lastAt, title: title ?? null, metrics: 'done' }
    metricsCache.set(cacheKey, value)
    if (metricsCache.size > METRICS_CACHE_LIMIT) {
      const oldest = metricsCache.keys().next()
      if (!oldest.done) metricsCache.delete(oldest.value)
    }
    return value
  }

  /**
   * Delete one Session's durable artifact, refusing anything the safety rules
   * cannot prove is that Session's own directory.
   * @param {string} id
   */
  async function deleteSession(id) {
    if (ctx.sessions.get(id) !== undefined) {
      const agents = ctx.get('agents')
      const running = agents !== undefined && typeof agents.get === 'function' && agents.get(id)?.status === 'running'
      throw new Error(running
        ? 'session is running a turn; stop it before deleting'
        : 'session is open in this Harness run; restart DeepSeek Harness to release it')
    }
    let snapshot
    try {
      snapshot = await ctx.sessionPersistence.stat(id)
    } catch (error) {
      throw new Error(`session is not stored: ${messageOf(error)}`)
    }
    if (snapshot === undefined) throw new Error('session is not stored')
    const location = snapshot.location
    if (location === undefined || typeof location.path !== 'string') {
      throw new Error('session has no durable artifact to remove')
    }
    const directory = dirname(location.path)
    const entries = await readdir(directory, { withFileTypes: true })
    if (entries.length === 0) {
      throw new Error('session artifact directory is empty')
    }
    for (const entry of entries) {
      if (!entry.isFile() || !SESSION_DIR_FILE.test(entry.name)) {
        throw new Error(`session artifact directory contains an unexpected entry: ${entry.name}`)
      }
    }
    const freedBytes = finite(snapshot.sizeBytes) ?? 0
    await rm(directory, { recursive: true, force: true })

    let removed = true
    try {
      await stat(location.path)
      removed = false
    } catch {
      removed = true
    }
    if (!removed) throw new Error('artifact still exists after removal')

    const registry = ctx.get('workspaceRegistry')
    if (registry !== undefined && typeof registry.list === 'function') {
      for (const workspace of registry.list()) {
        if (!workspace.sessionIds.includes(id)) continue
        try {
          await workspace.detachSession(id)
        } catch {
          // Registry accounting prunes unknown ids on its next mutation.
        }
      }
    }
    return { id, freedBytes }
  }

  // ---- Stored configuration and scheduled cleanup ------------------------

  /** @type {{ settings: typeof DEFAULT_SETTINGS, schedule: typeof DEFAULT_SCHEDULE, anchorAt: number, lastRun: object | null }} */
  let config = { settings: DEFAULT_SETTINGS, schedule: DEFAULT_SCHEDULE, anchorAt: 0, lastRun: null }
  let configLoaded = false
  let scheduledRunInFlight = false

  /** Read the stored document once per Host process. */
  async function loadConfig() {
    if (configLoaded) return
    configLoaded = true
    try {
      const parsed = JSON.parse(await readFile(scheduleFile(), 'utf8'))
      config = {
        settings: normalizeSettings(parsed?.settings),
        schedule: normalizeSchedule(parsed?.schedule),
        anchorAt: clampInt(parsed?.anchorAt, 0, Number.MAX_SAFE_INTEGER, 0),
        lastRun: parsed?.lastRun !== null && typeof parsed?.lastRun === 'object' ? parsed.lastRun : null,
      }
    } catch {
      // No stored document yet, or it is unreadable: keep the defaults.
    }
  }

  /** Persist the document atomically; a failed write must not break the panel. */
  async function saveConfig() {
    const file = scheduleFile()
    try {
      await mkdir(dirname(file), { recursive: true })
      const temporary = `${file}.tmp`
      await writeFile(temporary, JSON.stringify({ version: SCHEDULE_VERSION, ...config }, null, 2), 'utf8')
      await rename(temporary, file)
    } catch {
      // Scheduling still works for this process even when the document cannot be written.
    }
  }

  /** Next fire time for the stored schedule, or null when it is off. */
  function nextRunAt(now) {
    if (!config.schedule.enabled) return null
    return nextSlotAfterNow(config.schedule, config.anchorAt, now)
  }

  /** Projection handed to the browser; never exposes Host paths. */
  function publicConfig() {
    const now = Date.now()
    return {
      settings: config.settings,
      schedule: config.schedule,
      nextRunAt: nextRunAt(now),
      lastRun: config.lastRun,
      serverTime: now,
    }
  }

  /**
   * Merge a panel configuration. Timing fields re-arm the schedule; a rules
   * edit keeps the current cadence.
   * @param {Record<string, unknown>} payload
   */
  async function configure(payload) {
    await loadConfig()
    const previousTiming = JSON.stringify(config.schedule)
    if (payload.settings !== undefined) config.settings = normalizeSettings(payload.settings, config.settings)
    if (payload.schedule !== undefined) config.schedule = normalizeSchedule(payload.schedule, config.schedule)
    if (JSON.stringify(config.schedule) !== previousTiming) {
      config.anchorAt = Date.now()
    }
    await saveConfig()
    return publicConfig()
  }

  /**
   * Apply the stored scope and rules to a scan result. Context matching needs
   * the per-Session statistics, so it reads those logs first.
   * @param {Array<Record<string, any>>} sessions
   */
  async function selectTargets(sessions) {
    const settings = config.settings
    const active = ['age', 'keep', 'context', 'blank'].filter(key => settings.rules[key]?.on)
    if (active.length === 0) return []
    const scope = settings.scope
    const include = settings.include ?? DEFAULT_SETTINGS.include
    // Protected rows never enter the ranking: a kept Session neither consumes a
    // "keep the newest N" slot nor gets selected by any other rule.
    const scoped = (scope === 'all' ? [...sessions] : sessions.filter(row => (row.cwd ?? '') === scope))
      .filter(row => !((include.pinned !== true && row.pinned === true) || (include.scheduled !== true && row.scheduled === true)))
    if (settings.rules.context.on) {
      await eachLimit(scoped, METRICS_CONCURRENCY, async (row) => {
        if (typeof row.tokens === 'number') return
        try {
          const block = await metricsFor(row.id)
          row.tokens = block.tokens
          row.messages = block.messages
        } catch {
          row.tokens = null
        }
      })
    }
    const now = Date.now()
    const day = 86_400_000
    const ranked = scoped.sort((left, right) => (right.updatedAt || 0) - (left.updatedAt || 0))
    const matched = []
    ranked.forEach((row, index) => {
      const reasons = []
      if (settings.rules.age.on && typeof row.updatedAt === 'number' && now - row.updatedAt > settings.rules.age.days * day) reasons.push('age')
      if (settings.rules.keep.on && index >= settings.rules.keep.count) reasons.push('keep')
      if (settings.rules.context.on && typeof row.tokens === 'number' && row.tokens >= settings.rules.context.tokens) reasons.push('context')
      if (settings.rules.blank.on && row.blank === true) reasons.push('blank')
      const hit = settings.combine === 'all' ? reasons.length === active.length : reasons.length > 0
      if (hit) matched.push(row)
    })
    return matched
  }

  /**
   * One scheduled pass: the same rules the panel shows, applied without a
   * browser. Live Sessions are skipped, never deleted.
   * @param {number} slot - the scheduled instant this pass belongs to.
   */
  async function runScheduled(slot) {
    const started = Date.now()
    const record = {
      at: started, finishedAt: null, scanned: 0, matched: 0,
      deleted: 0, failed: 0, skipped: 0, freedBytes: 0, error: null,
    }
    try {
      const { sessions } = await scan()
      record.scanned = sessions.length
      const targets = await selectTargets(sessions)
      record.matched = targets.length
      for (const row of targets) {
        if (row.live === true) {
          record.skipped += 1
          continue
        }
        try {
          const removed = await deleteSession(row.id)
          record.deleted += 1
          record.freedBytes += removed.freedBytes
        } catch {
          record.failed += 1
        }
      }
    } catch (error) {
      record.error = messageOf(error)
    }
    record.finishedAt = Date.now()
    config.lastRun = record
    config.anchorAt = slot
    await saveConfig()
  }

  /** Called by the Host interval: run once when the stored slot has passed. */
  async function tick() {
    await loadConfig()
    if (!config.schedule.enabled) return
    if (scheduledRunInFlight) return
    const now = Date.now()
    let slot = nextSlotAfter(config.schedule, config.anchorAt || now)
    if (slot > now) return
    // Collapse every missed window into the newest one: a Host that was off for
    // a week runs a single catch-up pass instead of a burst.
    let guard = 0
    for (;;) {
      const following = nextSlotAfter(config.schedule, slot)
      if (following > now || guard >= 10_000) break
      slot = following
      guard += 1
    }
    scheduledRunInFlight = true
    try {
      await runScheduled(slot)
    } finally {
      scheduledRunInFlight = false
    }
  }

  /** @param {Record<string, unknown>} payload */
  async function handle(payload) {
    const action = typeof payload.action === 'string' ? payload.action : 'scan'
    if (action === 'scan') return await scan()
    if (action === 'state') {
      await loadConfig()
      return publicConfig()
    }
    if (action === 'configure') return await configure(payload)
    if (action === 'metrics') {
      const ids = Array.isArray(payload.ids) ? payload.ids.filter(id => typeof id === 'string') : []
      if (ids.length > METRICS_LIMIT) throw new Error(`at most ${METRICS_LIMIT} sessions per metrics request`)
      const result = {}
      await eachLimit(ids, METRICS_CONCURRENCY, async (id) => {
        try {
          result[id] = await metricsFor(id)
        } catch (error) {
          result[id] = { messages: null, tokens: null, updatedAt: null, title: null, metrics: 'failed', error: messageOf(error) }
        }
      })
      return { metrics: result }
    }
    if (action === 'delete') {
      const ids = Array.isArray(payload.ids) ? payload.ids.filter(id => typeof id === 'string') : []
      if (ids.length === 0) throw new Error('no sessions selected')
      if (ids.length > DELETE_LIMIT) throw new Error(`at most ${DELETE_LIMIT} sessions per delete request`)
      const results = []
      for (const id of ids) {
        try {
          const removed = await deleteSession(id)
          results.push({ id: removed.id, ok: true, freedBytes: removed.freedBytes })
        } catch (error) {
          results.push({ id, ok: false, error: messageOf(error) })
        }
      }
      return { results }
    }
    throw new Error(`unknown action: ${action}`)
  }

  return {
    /** Read the persisted configuration once, at activation. */
    async load() {
      await loadConfig()
    },
    /** Run one due scheduled pass; called by the Host interval. */
    tick,
    /**
     * Serve one batch request from the panel.
     * @param {Request} request
     */
    async serve(request) {
      try {
        const payload = request.method === 'GET' ? {} : await request.json()
        const result = await handle(payload === null || typeof payload !== 'object' ? {} : payload)
        return json({ ok: true, result })
      } catch (error) {
        return json({ ok: false, error: messageOf(error) })
      }
    },
  }
}

/**
 * Mount the batch route. The Host composes `connection` and a persistence
 * backend in every profile that stores Sessions; without either, the plugin
 * stays inactive instead of serving half a surface.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const cleaner = createCleaner(ctx)
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: request => cleaner.serve(request),
  }), 'session-cleaner: /api/session-cleanup route')

  // The schedule lives on the Host so it runs without an open panel. The timer
  // is unref'd: it must never hold the process open on its own.
  ctx.effect(() => {
    const timer = setInterval(() => { void cleaner.tick() }, SCHEDULE_TICK_MS)
    if (typeof timer.unref === 'function') timer.unref()
    return () => clearInterval(timer)
  }, 'session-cleaner: schedule tick')

  void cleaner.load()
}