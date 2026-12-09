import test from 'node:test';
import assert from 'node:assert/strict';
import { STATUSES, STORAGE_KEY, seedIssues, isIssue, loadIssues, saveIssues, addIssue, changeStatus, filterIssues } from '../public/board.js';

function memoryStorage(initial) {
  const data = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('sample board is valid and independently created', () => {
  const issues = seedIssues();
  assert.ok(issues.every(isIssue));
  assert.deepEqual(issues.map((issue) => issue.status).sort(), [...STATUSES].sort());
  issues[0].title = 'Changed';
  assert.notEqual(seedIssues()[0].title, 'Changed');
});

test('create trims titles, allocates a unique ID, and leaves original unchanged', () => {
  const original = seedIssues();
  const updated = addIssue(original, '  Test feature  ', 'Low');
  assert.equal(original.length, 3);
  assert.deepEqual(updated.at(-1), { id: 'DEMO-4', title: 'Test feature', priority: 'Low', status: 'To Do' });
  assert.equal(addIssue([], 'First issue', 'High')[0].id, 'DEMO-1');
  assert.equal(addIssue([original[2]], 'Sparse IDs', 'High').at(-1).id, 'DEMO-4');
});

test('create enforces title, priority, and ID boundaries', () => {
  for (const title of ['', '   ', null, 'x'.repeat(121)]) {
    assert.throws(() => addIssue([], title, 'Medium'), /title/);
  }
  assert.equal(addIssue([], 'x'.repeat(120), 'High')[0].title.length, 120);
  assert.throws(() => addIssue([], 'Title', 'Urgent'), /priority/);
  assert.throws(() => addIssue([{ ...seedIssues()[0], id: `DEMO-${Number.MAX_SAFE_INTEGER}` }], 'Title', 'High'), /limit/);
});

test('status transitions are immutable and reject unknown statuses and issues', () => {
  const issues = seedIssues();
  for (const status of STATUSES) {
    assert.equal(changeStatus(issues, 'DEMO-1', status)[0].status, status);
  }
  assert.equal(issues[0].status, 'Done');
  assert.throws(() => changeStatus(issues, 'DEMO-1', 'Blocked'), /status/);
  assert.throws(() => changeStatus(issues, 'DEMO-99', 'Done'), /not found/);
});

test('filter combines case-insensitive title/ID search with exact priority', () => {
  const issues = seedIssues();
  assert.equal(filterIssues(issues, '  DEMO-2 ', '')[0].id, 'DEMO-2');
  assert.equal(filterIssues(issues, 'LOCAL', 'High')[0].id, 'DEMO-2');
  assert.equal(filterIssues(issues, 'local', 'Low').length, 0);
  assert.equal(filterIssues(issues, '', '').length, 3);
  assert.equal(filterIssues(issues, 'no match', '').length, 0);
});

test('storage round-trips issues, including an empty board', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadIssues(storage), { issues: seedIssues(), warning: '' });
  assert.equal(saveIssues(storage, seedIssues()), true);
  assert.deepEqual(loadIssues(storage).issues, seedIssues());
  saveIssues(storage, []);
  assert.deepEqual(loadIssues(storage).issues, []);
});

test('invalid stored data falls back safely', () => {
  const sample = seedIssues()[0];
  for (const value of ['not json', 'null', '{}', '[null]', JSON.stringify([sample, sample]),
    JSON.stringify([{ ...sample, status: 'Invalid' }]), JSON.stringify([{ ...sample, title: ' ' }]),
    JSON.stringify([{ ...sample, id: 'DEMO-0' }]), JSON.stringify([{ ...sample, id: 'DEMO-9999999999999999999999' }])]) {
    const result = loadIssues(memoryStorage(value));
    assert.deepEqual(result.issues, seedIssues());
    assert.match(result.warning, /unavailable/);
  }
});

test('blocked storage and quota failures do not crash the app', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } };
  assert.deepEqual(loadIssues(blocked).issues, seedIssues());
  assert.equal(saveIssues(blocked, seedIssues()), false);
  assert.ok(loadIssues(undefined).warning);
  assert.equal(saveIssues(undefined, []), false);
});

test('HTML-like issue titles are retained as plain data', () => {
  const title = '<img src=x onerror=alert(1)>';
  assert.equal(addIssue([], title, 'Low')[0].title, title);
});
