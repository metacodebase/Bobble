const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync('src/features/mind-map/build-theme-map.ts', 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const exportsObject = {};
vm.runInNewContext(js, {
  exports: exportsObject, Date, Map, Set, Intl, console,
  require: () => ({ bobbleItemKey: (id) => `bobble:${id}`, taskItemKey: (id) => `task:${id}` }),
});
const { buildThemeBrainMap } = exportsObject;
const now = new Date();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
const stamp = now.toISOString();
const overrides = { names: {}, merges: {}, itemThemes: {}, customThemes: [] };
const bobble = { _id: 'b1', title: 'Family school', status: 'ready', createdAt: stamp };
const task = { _id: 't1', title: 'School task', bobble: 'b1', done: true, createdAt: stamp, completedAt: stamp };
const build = (range, extra = {}) => buildThemeBrainMap({ bobbles: [bobble], tasks: [task], overrides, range, ...extra });

assert.match(build(null).insight.detail, /^1 Bobble captured, 1 task done/);
assert.match(build({ start: today, end: tomorrow }).insight.detail, /^1 Bobble captured, 1 task done/);
assert.match(build({ start: yesterday, end: today }).insight.detail, /^0 Bobbles captured, 0 tasks done/);
assert.match(build(null, { bobbles: [{ ...bobble, status: 'failed' }] }).insight.detail, /^0 Bobbles captured/);
assert.match(build(null, { bobbles: [{ ...bobble, archived: true }] }).insight.detail, /^0 Bobbles captured/);
const old = new Date(today); old.setDate(today.getDate() - 20);
assert.match(build({ start: today, end: tomorrow }, { tasks: [{ ...task, createdAt: old.toISOString() }] }).insight.detail, /1 task done/);
console.log('Brain Map weekly insight range and completion checks passed');

// Exercise the actual TanStack Query refetch behavior against local in-memory sources.
const { QueryClient, QueryObserver } = require('@tanstack/react-query');
const keys = { mindMap: { all: ['mindMap'] }, bobbles: { all: ['bobbles'] }, tasks: { list: (filter) => ['tasks', 'list', filter] } };
const refreshSource = fs.readFileSync('src/features/mind-map/refresh-source-queries.ts', 'utf8');
const refreshExports = {};
vm.runInNewContext(ts.transpileModule(refreshSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
  exports: refreshExports, Promise, require: () => ({ queryKeys: keys }),
});
(async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let remoteBobbles = ['before'];
  let remoteTasks = ['before'];
  const bobbleObserver = new QueryObserver(client, { queryKey: ['bobbles', 'all-pages'], queryFn: async () => remoteBobbles });
  const taskObserver = new QueryObserver(client, { queryKey: ['tasks', 'list', 'all'], queryFn: async () => remoteTasks });
  const unsubscribeBobbles = bobbleObserver.subscribe(() => {});
  const unsubscribeTasks = taskObserver.subscribe(() => {});
  await Promise.all([bobbleObserver.refetch(), taskObserver.refetch()]);
  remoteBobbles = ['updated Bobble']; remoteTasks = ['updated task'];
  await refreshExports.refreshBrainMapSources(client);
  assert.deepEqual(client.getQueryData(['bobbles', 'all-pages']), remoteBobbles);
  assert.deepEqual(client.getQueryData(['tasks', 'list', 'all']), remoteTasks);
  unsubscribeBobbles(); unsubscribeTasks(); client.clear();
  console.log('Brain Map source refresh checks passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
