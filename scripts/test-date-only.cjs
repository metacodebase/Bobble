const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(path) {
  const exports = {};
  const source = fs.readFileSync(path, 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports, Date, Map, Set, Intl, console });
  return exports;
}

const { normalizeSuggestedTasks, formatSuggestedDueLabel } = load('src/utils/suggested-tasks.ts');
const { mapTaskToItem, filterTasksByParam } = load('src/features/tasks/adapter.ts');
const { formatThemeDueLabel } = load('src/features/mind-map/format-due-label.ts');
const [suggestion] = normalizeSuggestedTasks([{ title: 'Dentist', dueDate: '2027-01-04' }]);
assert.equal(suggestion.dueDate, '2027-01-04');
assert.equal(suggestion.dueAt, undefined);
assert.doesNotMatch(formatSuggestedDueLabel(null, suggestion.dueDate), /\d:\d{2}|AM|PM/i);
const task = { _id: 'test', title: 'Dentist', dueDate: '2027-01-04', dueAt: null, done: false };
assert.doesNotMatch(mapTaskToItem(task).time, /\d:\d{2}|AM|PM/i);
assert.doesNotMatch(formatThemeDueLabel(null, '2027-01-04'), /\d:\d{2}|AM|PM/i);
assert.match(formatThemeDueLabel('2027-01-04T10:30:00Z'), /\d:\d{2}/);
assert.equal(filterTasksByParam([task], 'all').length, 1);
console.log('Date-only normalization, display and filtering passed');
