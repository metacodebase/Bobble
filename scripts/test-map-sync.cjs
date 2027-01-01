const assert = require('node:assert/strict');
const { reconcile } = require('../src/features/mind-map/reconcile.ts');
const empty = { names: {}, merges: {}, customThemes: [], itemThemes: {}, positions: {} };
const legacy = { ...empty, names: { work: 'Studio' }, positions: undefined };
const a = { ...empty, positions: { center: { x: 0.7, y: 0.1 } } };
const b = {
  ...empty,
  itemThemes: { 'task:1': 'work' },
  customThemes: [{ id: 'split-a', title: 'Ideas' }],
};
const merged = reconcile(empty, a, b);
assert.deepEqual(merged.value, { ...b, positions: a.positions });
assert.equal(reconcile(empty, a, merged.value).changed, false);
assert.deepEqual(reconcile(empty, legacy, a).value, { ...a, names: legacy.names });
const conflict = reconcile(empty, legacy, { ...a, names: { work: 'Projects' } });
assert.equal(conflict.conflict, true);
assert.equal(conflict.value.names.work, 'Projects');
const cyclic = reconcile(
  empty,
  { ...a, merges: { notes: 'work' } },
  { ...b, merges: { work: 'notes' } }
);
assert.equal(cyclic.conflict, true);
assert.deepEqual(cyclic.value.merges, { work: 'notes' });
assert.deepEqual(cyclic.value.positions, a.positions);
assert.deepEqual(reconcile(a, empty, merged.value).value, b);
console.log('PASS migration, replay, conflicts, cycle recovery, independent edits, reset');
