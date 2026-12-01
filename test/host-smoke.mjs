/**
 * Local smoke test for the session-cleaner Host half: a fake Context backed by
 * a temporary directory exercises scan, metrics, delete, and the refusal paths.
 * Run with `node test/host-smoke.mjs` from the package directory.
 */
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const plugin = await import('../index.js')

// Keep the stored schedule document inside the sandbox: the Host resolves it
// from DSH_HOME, and a test must never touch the real one.
const home = await mkdtemp(join(tmpdir(), 'sc-home-'))
process.env.DSH_HOME = home

const root = await mkdtemp(join(tmpdir(), 'sc-smoke-'))
const project = join(root, '--D-demo--')
const aDir = join(project, 'session-aaaa')
const bDir = join(project, 'session-bbbb')
const cDir = join(project, 'session-cccc')
const dDir = join(project, 'session-dddd')
for (const dir of [aDir, bDir, cDir, dDir]) await mkdir(dir, { recursive: true })
await writeFile(join(aDir, 'session.v4.jsonl.zstd'), 'x')
await writeFile(join(aDir, 'session.lock'), '')
await writeFile(join(bDir, 'session.v4.jsonl.zstd'), 'y')
await writeFile(join(cDir, 'session.v4.jsonl.zstd'), 'z')
await writeFile(join(cDir, 'stray.bin'), 'nope')
await writeFile(join(dDir, 'session.jsonl.zstd'), 'w')

const eventsOf = (id) => id === 'session-aaaa'
  ? [
      { type: 'user/message', time: 1_000, data: { role: 'user', content: [{ type: 'text', text: '  hello   world  ' }], source: { kind: 'user' } } },
      { type: 'assistant/message', time: 2_000, data: { turn: 1, step: 1, message: {}, stream: [], usage: { inputTokens: 1_000, outputTokens: 200 } } },
    ]
  : [{ type: 'user/message', time: 5_000, data: { role: 'user', content: [{ type: 'text', text: 'second' }], source: { kind: 'user' } } }]

const header = (id) => ({ version: 4, id, createdAt: 500, cwd: 'D:\\demo', isSeeded: false })

const persistence = {
  async list() {
    const alive = await readdir(project, { withFileTypes: true }).catch(() => [])
    const ids = alive.filter(e => e.name.startsWith('session-')).map(e => e.name)
    return ids.map(id => ({
      header: header(id),
      revision: `r-${id}`,
      eventCount: eventsOf(id).length,
      sizeBytes: 1234,
      location: { kind: 'jsonl', path: join(project, id, 'session.v4.jsonl.zstd') },
    }))
  },
  async stat(id) {
    try {
      await readdir(join(project, id))
    } catch {
      throw new Error('not found')
    }
    return {
      header: header(id),
      revision: `r-${id}`,
      eventCount: eventsOf(id).length,
      sizeBytes: 1234,
      location: { kind: 'jsonl', path: join(project, id, 'session.v4.jsonl.zstd') },
    }
  },
  async open(id) {
    return { read: async () => ({ eventState: 'detached', events: eventsOf(id) }), close: async () => {} }
  },
}

const live = new Set(['session-bbbb'])
const ctx = {
  sessionPersistence: persistence,
  sessions: { get: id => (live.has(id) ? { id } : undefined) },
  get(name) {
    if (name === 'sessionController') {
      return {
        async list() {
          return {
            items: [
              { sessionId: 'session-aaaa', updatedAt: 9_000, blank: false, projections: { kind: 'cached', asOfSeq: 1, values: { title: 'Named session' } } },
              { sessionId: 'session-bbbb', updatedAt: 8_000, blank: true, projections: undefined },
              { sessionId: 'session-cccc', updatedAt: 7_000, blank: false, projections: undefined },
            ],
          }
        },
      }
    }
    if (name === 'workspaceRegistry') {
      return {
        pinnedSessionIds: ['session-cccc'],
        list: () => [{ path: 'D:\\demo', title: 'Demo', sessionIds: ['session-aaaa', 'session-bbbb', 'session-cccc'], detachSession: async () => {} }],
      }
    }
    if (name === 'schedule') {
      return {
        async catalog() {
          return [{ id: 'task-1', status: 'active', target: { kind: 'new' }, involvedSessionIds: ['session-bbbb'] }]
        },
      }
    }
    if (name === 'agents') return { get: () => undefined }
    return undefined
  },
  effect(fn) { fn() },
  connection: { fetch: { register(route) { ctx.route = route; return async () => {} } } },
}

plugin.apply(ctx)
if (!ctx.route || ctx.route.path !== '/api/session-cleanup') throw new Error('route not registered')

async function post(body) {
  const response = await ctx.route.fetch(new Request('http://x/api/session-cleanup', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  }))
  return await response.json()
}

const scan = await post({ action: 'scan' })
if (!scan.ok) throw new Error('scan failed: ' + scan.error)
const byId = new Map(scan.result.sessions.map(s => [s.id, s]))
if (byId.get('session-aaaa')?.title !== 'Named session') throw new Error('title hint missing')
if (byId.get('session-aaaa')?.updatedAt !== 9_000) throw new Error('updatedAt missing')
if (scan.result.workspaces[0].title !== 'Demo') throw new Error('workspace title missing')
if (byId.get('session-cccc')?.pinned !== true) throw new Error('pinned flag missing: ' + JSON.stringify(byId.get('session-cccc')))
if (byId.get('session-bbbb')?.scheduled !== true) throw new Error('scheduled flag missing')
if (byId.get('session-aaaa')?.pinned !== false || byId.get('session-aaaa')?.scheduled !== false) throw new Error('flags leak onto unrelated sessions')

const metrics = await post({ action: 'metrics', ids: ['session-aaaa', 'session-cccc'] })
if (metrics.result.metrics['session-aaaa'].tokens !== 1_200) throw new Error('token high-water mismatch: ' + JSON.stringify(metrics.result.metrics['session-aaaa']))
if (metrics.result.metrics['session-aaaa'].messages !== 2) throw new Error('message count mismatch')
if (metrics.result.metrics['session-aaaa'].title !== 'hello world') throw new Error('derived title mismatch')

const refusedLive = await post({ action: 'delete', ids: ['session-bbbb'] })
if (refusedLive.result.results[0].ok !== false) throw new Error('live session was deletable')

const refusedStray = await post({ action: 'delete', ids: ['session-cccc'] })
if (refusedStray.result.results[0].ok !== false) throw new Error('directory with stray file was deletable: ' + JSON.stringify(refusedStray.result.results[0]))

const deleted = await post({ action: 'delete', ids: ['session-aaaa', 'session-dddd'] })
for (const outcome of deleted.result.results) {
  if (outcome.ok !== true) throw new Error('delete failed: ' + JSON.stringify(outcome))
}
const left = await readdir(project)
if (left.includes('session-aaaa') || left.includes('session-dddd')) throw new Error('directory still present')
if (!left.includes('session-bbbb') || !left.includes('session-cccc')) throw new Error('other sessions removed')

// ---- schedule ------------------------------------------------------------

const fresh = await post({ action: 'state' })
if (!fresh.ok) throw new Error('state failed: ' + fresh.error)
if (fresh.result.schedule.enabled !== false) throw new Error('schedule should start off')
if (fresh.result.nextRunAt !== null) throw new Error('a disabled schedule must not name a next run')

const configured = await post({
  action: 'configure',
  settings: { scope: 'all', combine: 'any', rules: { age: { on: true, days: 10 } } },
  schedule: { enabled: true, mode: 'hours', hours: 6 },
})
if (!configured.ok) throw new Error('configure failed: ' + configured.error)
const nextAt = configured.result.nextRunAt
if (typeof nextAt !== 'number' || Math.abs(nextAt - (Date.now() + 6 * 3_600_000)) > 5 * 60_000) {
  throw new Error('hours next run off: ' + new Date(nextAt).toString())
}

const clamped = await post({ action: 'configure', schedule: { enabled: true, mode: 'days', days: 0, hour: 99, minute: -5, hours: 0 } })
const timing = clamped.result.schedule
if (timing.days !== 1 || timing.hour !== 23 || timing.minute !== 0 || timing.hours !== 1) {
  throw new Error('clamping wrong: ' + JSON.stringify(timing))
}
if (typeof clamped.result.nextRunAt !== 'number' || clamped.result.nextRunAt <= Date.now()) {
  throw new Error('days schedule did not name a future run')
}

const stored = JSON.parse(await readFile(join(home, 'storages', 'dsh-session-cleaner', 'schedule.json'), 'utf8'))
if (stored.version !== 1) throw new Error('schedule document version missing')
if (stored.schedule.mode !== 'days' || stored.schedule.days !== 1) throw new Error('schedule not persisted: ' + JSON.stringify(stored.schedule))
if (stored.settings.rules.age.on !== true || stored.settings.rules.age.days !== 10) throw new Error('rules not persisted')
if (fresh.result.settings.include.pinned !== false || fresh.result.settings.include.scheduled !== false) {
  throw new Error('protected kinds must start kept: ' + JSON.stringify(fresh.result.settings.include))
}

// ---- protected kinds -----------------------------------------------------
// A scheduled pass is the only path that applies the stored rules on the Host,
// so it is also the honest way to prove the protection filter.

const realSetInterval = globalThis.setInterval
const timers = []
globalThis.setInterval = (fn) => { timers.push(fn); return { unref() {} } }

/**
 * Store a due configuration, restart the cleaner against it, and run one pass.
 * @param {{ pinned: boolean, scheduled: boolean }} include
 */
async function scheduledPass(include) {
  const file = join(home, 'storages', 'dsh-session-cleaner', 'schedule.json')
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify({
    version: 1,
    settings: { scope: 'all', combine: 'any', include, rules: { age: { on: true, days: 0 } } },
    schedule: { enabled: true, mode: 'hours', hours: 1, days: 1, hour: 3, minute: 0 },
    anchorAt: Date.now() - 2 * 3_600_000,
    lastRun: null,
  }), 'utf8')
  timers.length = 0
  plugin.apply(ctx)
  await new Promise(resolve => setTimeout(resolve, 30))
  // The interval callback fires `void tick()`, so wait for the recorded run.
  timers[0]()
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const state = await post({ action: 'state' })
    if (state.result.lastRun !== null && state.result.lastRun !== undefined) return state.result.lastRun
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error('scheduled pass never recorded a run')
}

try {
  const keptBoth = await scheduledPass({ pinned: false, scheduled: false })
  if (keptBoth.matched !== 0) throw new Error('protected sessions entered the rule result: ' + JSON.stringify(keptBoth))

  const pinnedAllowed = await scheduledPass({ pinned: true, scheduled: false })
  if (pinnedAllowed.matched !== 1) throw new Error('pinned toggle did not admit the pinned session: ' + JSON.stringify(pinnedAllowed))
  if (pinnedAllowed.failed !== 1 || pinnedAllowed.deleted !== 0) throw new Error('stray-file refusal lost: ' + JSON.stringify(pinnedAllowed))

  const scheduledAllowed = await scheduledPass({ pinned: false, scheduled: true })
  if (scheduledAllowed.matched !== 1 || scheduledAllowed.skipped !== 1) {
    throw new Error('scheduled toggle did not admit the task session: ' + JSON.stringify(scheduledAllowed))
  }
  if (scheduledAllowed.deleted !== 0) throw new Error('a live session was deleted: ' + JSON.stringify(scheduledAllowed))
} finally {
  globalThis.setInterval = realSetInterval
}

const { nextSlotAfter, nextSlotAfterNow } = plugin
const base = new Date(2026, 10, 30, 11, 0, 0).getTime()
const hourly = { mode: 'hours', hours: 6, days: 1, hour: 3, minute: 0 }
if (nextSlotAfter(hourly, base) !== base + 6 * 3_600_000) throw new Error('hourly slot wrong')
const everyTwoDays = { mode: 'days', days: 2, hour: 3, minute: 30, hours: 24 }
if (nextSlotAfter(everyTwoDays, new Date(2026, 10, 30, 1, 0, 0).getTime()) !== new Date(2026, 10, 30, 3, 30, 0).getTime()) {
  throw new Error('same-day slot wrong')
}
if (nextSlotAfter(everyTwoDays, base) !== new Date(2026, 11, 2, 3, 30, 0).getTime()) throw new Error('multi-day slot wrong')
if (nextSlotAfterNow(hourly, base, base + 13 * 3_600_000) !== base + 18 * 3_600_000) throw new Error('catch-up slot wrong')

await rm(root, { recursive: true, force: true })
await rm(home, { recursive: true, force: true })
console.log('smoke ok:', JSON.stringify({
  scan: scan.result.sessions.length,
  workspaces: scan.result.workspaces.length,
  freed: deleted.result.results[0].freedBytes,
  nextRunInHours: Math.round((nextAt - Date.now()) / 3_600_000),
}))