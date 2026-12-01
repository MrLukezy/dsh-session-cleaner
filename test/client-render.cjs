/**
 * Structural render check for the browser half: runs the bundle factory with a
 * tiny React stand-in, captures the registered panel component, and renders it
 * once empty and once with seeded rows.
 */
const fs = require('node:fs')
const path = require('node:path')

const states = []
let hookIndex = 0
const effects = []
const fakeReact = {
  createElement(type, props, ...children) {
    return { type, props: props || {}, children: children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false) }
  },
  useState(initial) {
    const index = hookIndex++
    if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial
    const set = (value) => { states[index] = typeof value === 'function' ? value(states[index]) : value }
    return [states[index], set]
  },
  useMemo(factory) { hookIndex++; return factory() },
  useEffect(effect) { effects.push(effect); hookIndex++ },
  useRef(initial) {
    const index = hookIndex++
    if (!(index in states)) states[index] = { current: initial }
    return states[index]
  },
}

const logged = []
const fakeWindow = {
  __ModuleLoader__: { load(entry) { logged.push(entry) } },
  localStorage: { getItem: () => null, setItem: () => {} },
  addEventListener: () => {},
  removeEventListener: () => {},
}

const source = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8')
new Function('window', 'fetch', source)(fakeWindow, async () => { throw new Error('no network in render check') })

if (logged.length !== 1) throw new Error('client bundle did not register exactly one factory')
const factory = logged[0].factory
if (logged[0].id !== 'dsh-session-cleaner') throw new Error('bundle id mismatch: ' + logged[0].id)

const plugin = factory((name) => {
  if (name === 'react') return fakeReact
  throw new Error('unexpected require: ' + name)
})

const registrations = []
const t = (key, params) => key + (params ? '(' + Object.values(params).join(',') + ')' : '')
const ctx = {
  effect(fn) { const disposer = fn(); return disposer },
  locale: { register() { return () => {} }, bind() { return t }, subscribe() { return () => {} } },
  slots: {
    inject(key, callback) { callback(); return () => {} },
    register(options, component) { registrations.push({ options, component }); return () => {} },
  },
}

plugin.inject.join(',') === 'slots,locale' || (() => { throw new Error('inject face changed') })()
plugin.apply(ctx)
const main = registrations.find(r => r.options.name === 'main')
const sidebar = registrations.find(r => r.options.name === 'sidebar.panellist')
if (!main || main.options.key !== 'session-cleanup') throw new Error('main panel not registered')
if (!sidebar || sidebar.options.id !== 'session-cleanup') throw new Error('sidebar entry not registered')
if (!sidebar.options.label().includes('panel')) throw new Error('sidebar label not localized: ' + sidebar.options.label())

function render(props) {
  hookIndex = 0
  return main.component(props)
}

function walk(node, visit) {
  if (node === null || node === undefined) return
  if (Array.isArray(node)) { for (const item of node) walk(item, visit); return }
  if (typeof node !== 'object') return
  visit(node)
  walk(node.children, visit)
}

function tags(tree) {
  const counts = {}
  walk(tree, (node) => {
    const key = typeof node.type === 'function' ? 'fn:' + (node.type.name || 'anonymous') : String(node.type)
    counts[key] = (counts[key] || 0) + 1
  })
  return counts
}

const empty = render({ t })
const emptyTags = tags(empty)
if (emptyTags.style !== 1) throw new Error('style element missing')
if (emptyTags.table !== 1) throw new Error('table missing')
if (!JSON.stringify(empty).includes('emptyAll')) throw new Error('empty state copy missing')
console.log('empty render ok:', JSON.stringify(emptyTags))

const sessions = [
  { id: 'session-1111', cwd: 'D:\\demo', workspace: 'Demo', title: 'First session', createdAt: 1, updatedAt: Date.now() - 40 * 86400000, blank: false, live: false, running: false, subagent: false, forked: false, sizeBytes: 2_500_000, eventCount: 12, tokens: 150_000, messages: 20, metrics: 'done' },
  { id: 'session-2222', cwd: 'D:\\demo', workspace: 'Demo', title: 'Second session', createdAt: 1, updatedAt: Date.now() - 2 * 86400000, blank: false, live: false, running: false, subagent: false, forked: false, sizeBytes: 900_000, eventCount: 8, tokens: 4_000, messages: 5, metrics: 'done' },
  { id: 'session-3333', cwd: 'D:\\demo', workspace: 'Demo', title: null, createdAt: 1, updatedAt: Date.now(), blank: true, live: false, running: false, subagent: false, forked: false, sizeBytes: 1_000, eventCount: 1, tokens: null, messages: null, metrics: 'pending' },
]
states[2] = sessions
states[4] = {
  age: { on: true, days: 30 },
  keep: { on: false, count: 20 },
  context: { on: false, tokens: 100_000 },
  blank: { on: false },
}

const filled = render({ t })
const pendingEffects = effects.splice(0)
for (const effect of pendingEffects) effect()
const json = JSON.stringify(render({ t }))
const filledTags = tags(render({ t }))
const rows = filledTags.tr
// header row + 3 session rows
if (rows !== 4) throw new Error('expected header + 3 rows, got ' + rows)
if (!json.includes('session-1111') || !json.includes('session-3333')) throw new Error('session ids missing')
if (!json.includes('hitCount(1)')) throw new Error('rule hit count missing: ' + (json.match(/hitCount\([^)]*\)/g) || []))
if (!json.includes('selected(1)')) throw new Error('selection count missing')
if (!json.includes('2.4 MB')) throw new Error('size formatting missing')
if (!json.includes('150k')) throw new Error('token formatting missing')
if (!json.includes('badgeBlank')) throw new Error('blank badge missing')
if (filledTags['fn:CheckIcon'] !== 4) throw new Error('expected 4 custom checkboxes, got ' + filledTags['fn:CheckIcon'])
if (filledTags.section !== 4) throw new Error('expected 4 cards, got ' + filledTags.section)
if (!json.includes('protectPinned') || !json.includes('protectScheduled')) throw new Error('protection toggles missing')

function byClass(tree, name) {
  const hits = []
  walk(tree, (node) => { if (node.props && node.props.className === name) hits.push(node) })
  return hits
}

// 4 rule switches + 2 protection switches + the schedule switch
if (byClass(filled, 'sc-switch').length !== 7) throw new Error('expected 7 switches, got ' + byClass(filled, 'sc-switch').length)
if (byClass(filled, 'sc-protect').length !== 1) throw new Error('protection block missing')

// A pinned row and a schedule-owned row are kept until their toggle is on.
const guardedSessions = sessions.map((row, index) => (
  index === 0 ? { ...row, pinned: true } : index === 1 ? { ...row, scheduled: true } : { ...row, pinned: false, scheduled: false }
))
states[2] = guardedSessions
const guarded = render({ t })
const guardedJson = JSON.stringify(guarded)
if (!guardedJson.includes('badgePinned')) throw new Error('pinned badge missing')
if (!guardedJson.includes('badgeScheduled')) throw new Error('scheduled badge missing')
if (!guardedJson.includes('hitCount(0)')) throw new Error('a protected row was matched: ' + (guardedJson.match(/hitCount\([^)]*\)/g) || []))
for (const effect of effects.splice(0)) effect()
if (byClass(render({ t }), 'sc-sel').length !== 0) throw new Error('a protected row was selected')

// Turning on the pinned toggle admits it again.
states[6] = { pinned: true, scheduled: false }
const allowed = render({ t })
if (!JSON.stringify(allowed).includes('hitCount(1)')) {
  throw new Error('pinned toggle did not admit the pinned row: ' + (JSON.stringify(allowed).match(/hitCount\([^)]*\)/g) || []))
}
for (const effect of effects.splice(0)) effect()
if (byClass(render({ t }), 'sc-sel').length !== 1) throw new Error('pinned row not selected after enabling its toggle')
console.log('protection render ok')
console.log('filled render ok:', JSON.stringify(filledTags))
console.log('effects registered:', effects.length)