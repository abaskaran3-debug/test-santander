/**
 * Board model regression tests: each named case isolates one public contract.
 * Table-driven cases keep boundary failures identifiable without dependencies.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STATUSES, PRIORITIES, STORAGE_KEY, seedIssues, isIssue,
  loadIssues, saveIssues, addIssue, changeStatus, filterIssues,
} from '../public/board.js';

/**
 * Build a fresh localStorage-compatible fake containing an optional raw value.
 * Raw strings allow malformed JSON to be tested without touching browser state.
 * @param {string} [initial] Serialized board stored under the application key.
 * @returns {{getItem: Function, setItem: Function}} Isolated in-memory storage.
 */
function memoryStorage(initial) {
  const data = new Map(initial === undefined ? [] : [[STORAGE_KEY, initial]]);
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

/** Freeze both collection and records so attempted input mutations fail loudly. */
function frozenIssues() {
  return Object.freeze(seedIssues().map(Object.freeze));
}

describe('seedIssues', () => {
  it('creates valid issues', () => {
    assert.ok(seedIssues().every(isIssue));
  });

  it('assigns unique IDs', () => {
    const issues = seedIssues();
    assert.equal(new Set(issues.map(({ id }) => id)).size, issues.length);
  });

  it('includes one issue for each workflow status', () => {
    assert.deepEqual(seedIssues().map(({ status }) => status).sort(), [...STATUSES].sort());
  });

  it('creates independent arrays and records on every call', () => {
    const first = seedIssues();
    const second = seedIssues();
    assert.notStrictEqual(first, second);
    first.forEach((issue, index) => assert.notStrictEqual(issue, second[index]));
    first[0].title = 'Changed';
    first.pop();
    assert.deepEqual(second, seedIssues());
  });
});

/** Validate records independently from loading so each invalid field is visible. */
describe('isIssue', () => {
  for (const priority of PRIORITIES) {
    for (const status of STATUSES) {
      it(`accepts priority ${priority} with status ${status}`, () => {
        assert.equal(isIssue({ ...seedIssues()[0], priority, status }), true);
      });
    }
  }

  for (const [label, patch] of [
    ['one-character title', { title: 'x' }],
    ['120-character title', { title: 'x'.repeat(120) }],
    ['HTML-like title as plain data', { title: '<b>example</b>' }],
    ['largest safe ID', { id: `DEMO-${Number.MAX_SAFE_INTEGER}` }],
  ]) {
    it(`accepts ${label}`, () => assert.equal(isIssue({ ...seedIssues()[0], ...patch }), true));
  }

  for (const [label, value] of [
    ['null', null], ['undefined', undefined], ['a string', 'issue'],
    ['a number', 1], ['a boolean', true], ['an array', []], ['an empty object', {}],
  ]) {
    it(`rejects ${label} instead of a record`, () => assert.equal(isIssue(value), false));
  }

  for (const [field, values] of [
    ['id', [undefined, null, 1, '', 'DEMO-0', 'DEMO-01', 'DEMO--1', 'DEMO-1.5', 'DEMO-1e3', 'demo-1', 'OTHER-1', 'DEMO-1 ', `DEMO-${Number.MAX_SAFE_INTEGER + 1}`]],
    ['title', [undefined, null, 1, '', ' \t\n ', 'x'.repeat(121)]],
    ['priority', [undefined, null, '', 'Urgent', 'high']],
    ['status', [undefined, null, '', 'Blocked', 'done']],
  ]) {
    for (const value of values) {
      it(`rejects ${field} = ${String(JSON.stringify(value))}`, () => {
        assert.equal(isIssue({ ...seedIssues()[0], [field]: value }), false);
      });
    }
  }
});

describe('addIssue', () => {
  it('trims surrounding whitespace from titles', () => {
    assert.equal(addIssue([], ' \tTest feature\n ', 'Low')[0].title, 'Test feature');
  });

  it('preserves internal whitespace and HTML-like text', () => {
    const title = '<img src=x onerror=alert(1)>  example';
    assert.equal(addIssue([], title, 'Low')[0].title, title);
  });

  it('starts an empty board at DEMO-1 in To Do', () => {
    assert.deepEqual(addIssue([], 'First issue', 'High'), [
      { id: 'DEMO-1', title: 'First issue', priority: 'High', status: 'To Do' },
    ]);
  });

  it('allocates above the largest ID even when IDs are sparse and unsorted', () => {
    const sample = seedIssues()[0];
    const issues = [{ ...sample, id: 'DEMO-9' }, { ...sample, id: 'DEMO-2' }];
    assert.equal(addIssue(issues, 'Next issue', 'Low').at(-1).id, 'DEMO-10');
  });

  it('appends without mutating existing records or the input array', () => {
    const original = frozenIssues();
    const updated = addIssue(original, 'New issue', 'Low');
    assert.notStrictEqual(updated, original);
    assert.deepEqual(updated.slice(0, -1), original);
    assert.equal(original.length, 3);
  });

  for (const priority of PRIORITIES) {
    it(`accepts ${priority} priority`, () => {
      assert.equal(addIssue([], 'Title', priority)[0].priority, priority);
    });
  }

  for (const [label, title] of [
    ['empty', ''], ['whitespace-only', ' \t\n '], ['null', null],
    ['undefined', undefined], ['numeric', 42], ['object', {}], ['too long', 'x'.repeat(121)],
  ]) {
    it(`rejects a ${label} title`, () => {
      assert.throws(() => addIssue([], title, 'Medium'), /Enter a title between 1 and 120 characters\./);
    });
  }

  for (const length of [1, 120]) {
    it(`accepts a trimmed title of exactly ${length} characters`, () => {
      assert.equal(addIssue([], `  ${'x'.repeat(length)}  `, 'High')[0].title, 'x'.repeat(length));
    });
  }

  for (const priority of ['Urgent', 'high', '', null, undefined]) {
    it(`rejects priority ${String(priority)}`, () => {
      assert.throws(() => addIssue([], 'Title', priority), /Choose a valid priority\./);
    });
  }

  it('can allocate the largest safe integer ID', () => {
    const issues = [{ ...seedIssues()[0], id: `DEMO-${Number.MAX_SAFE_INTEGER - 1}` }];
    assert.equal(addIssue(issues, 'Last issue', 'Low').at(-1).id, `DEMO-${Number.MAX_SAFE_INTEGER}`);
  });

  it('rejects ID exhaustion without mutating the board', () => {
    const issues = Object.freeze([Object.freeze({ ...seedIssues()[0], id: `DEMO-${Number.MAX_SAFE_INTEGER}` })]);
    assert.throws(() => addIssue(issues, 'Title', 'High'), /Issue ID limit reached/);
    assert.equal(issues.length, 1);
  });
});

/** All workflow pairs are supported, including selecting the current status. */
describe('changeStatus', () => {
  for (const from of STATUSES) {
    for (const to of STATUSES) {
      it(`moves ${from} to ${to} without changing other fields`, () => {
        const issue = Object.freeze({ ...seedIssues()[0], status: from });
        const issues = Object.freeze([issue]);
        const updated = changeStatus(issues, issue.id, to);
        assert.deepEqual(updated, [{ ...issue, status: to }]);
        assert.notStrictEqual(updated, issues);
        assert.notStrictEqual(updated[0], issue);
        assert.equal(issue.status, from);
      });
    }
  }

  it('leaves non-target records unchanged and preserves order', () => {
    const issues = frozenIssues();
    const updated = changeStatus(issues, 'DEMO-2', 'Done');
    assert.deepEqual(updated.map(({ id }) => id), issues.map(({ id }) => id));
    assert.strictEqual(updated[0], issues[0]);
    assert.strictEqual(updated[2], issues[2]);
    assert.equal(issues[1].status, 'In Progress');
  });

  for (const status of ['Blocked', 'done', '', null, undefined]) {
    it(`rejects status ${String(status)}`, () => {
      assert.throws(() => changeStatus(frozenIssues(), 'DEMO-1', status), /Choose a valid status\./);
    });
  }

  it('rejects a missing issue ID', () => {
    assert.throws(() => changeStatus(frozenIssues(), 'DEMO-99', 'Done'), /Issue not found\./);
  });

  it('rejects a transition on an empty board', () => {
    assert.throws(() => changeStatus([], 'DEMO-1', 'Done'), /Issue not found\./);
  });
});

describe('filterIssues', () => {
  for (const [label, query, priority, expected] of [
    ['empty filters', '', '', ['DEMO-1', 'DEMO-2', 'DEMO-3']],
    ['whitespace-only query', ' \t ', '', ['DEMO-1', 'DEMO-2', 'DEMO-3']],
    ['trimmed case-insensitive ID', '  demo-2 ', '', ['DEMO-2']],
    ['case-insensitive title', 'LOCAL', '', ['DEMO-2']],
    ['partial title', 'agent', '', ['DEMO-1', 'DEMO-3']],
    ['priority only', '', 'High', ['DEMO-1', 'DEMO-2']],
    ['matching combined filters', 'local', 'High', ['DEMO-2']],
    ['nonmatching combined filters', 'local', 'Low', []],
    ['unknown query', 'no match', '', []],
    ['case-sensitive priority', '', 'high', []],
    ['unknown priority', '', 'Urgent', []],
    ['literal search characters', '.*', '', []],
  ]) {
    it(`handles ${label}`, () => {
      assert.deepEqual(filterIssues(frozenIssues(), query, priority).map(({ id }) => id), expected);
    });
  }

  it('returns an empty result for an empty board', () => {
    assert.deepEqual(filterIssues([], '', ''), []);
  });

  it('returns a new array without cloning or modifying matching records', () => {
    const issues = frozenIssues();
    const result = filterIssues(issues, '', '');
    assert.notStrictEqual(result, issues);
    result.forEach((issue, index) => assert.strictEqual(issue, issues[index]));
  });
});

/** Persistence tests distinguish absent, corrupt, and inaccessible storage. */
describe('loadIssues', () => {
  it('seeds a missing board without a warning', () => {
    assert.deepEqual(loadIssues(memoryStorage()), { issues: seedIssues(), warning: '' });
  });

  it('reads the application storage key', () => {
    const storage = { getItem(key) { assert.equal(key, STORAGE_KEY); return '[]'; } };
    assert.deepEqual(loadIssues(storage), { issues: [], warning: '' });
  });

  it('loads valid stored records without a warning', () => {
    const issues = [addIssue([], 'Saved title', 'Low')[0]];
    assert.deepEqual(loadIssues(memoryStorage(JSON.stringify(issues))), { issues, warning: '' });
  });

  it('preserves a saved empty board rather than reseeding', () => {
    assert.deepEqual(loadIssues(memoryStorage('[]')), { issues: [], warning: '' });
  });

  for (const [label, raw] of [
    ['malformed JSON', 'not json'], ['empty string', ''], ['null', 'null'],
    ['object', '{}'], ['string', '"board"'], ['number', '42'],
    ['null record', '[null]'], ['incomplete record', '[{}]'],
    ['duplicate IDs', JSON.stringify([seedIssues()[0], seedIssues()[0]])],
    ...[
      ['id', 'DEMO-0'], ['id', `DEMO-${Number.MAX_SAFE_INTEGER + 1}`],
      ['title', ' '], ['title', 'x'.repeat(121)],
      ['priority', 'Urgent'], ['status', 'Blocked'],
    ].map(([field, value]) => [
      `invalid ${field} = ${JSON.stringify(value)}`, JSON.stringify([{ ...seedIssues()[0], [field]: value }]),
    ]),
    ['mixed valid and invalid records', JSON.stringify([seedIssues()[0], {}])],
  ]) {
    it(`falls back with a warning for ${label}`, () => {
      const storage = memoryStorage(raw);
      const loaded = loadIssues(storage);
      assert.deepEqual(loaded.issues, seedIssues());
      assert.match(loaded.warning, /Saved board unavailable/);
      assert.equal(storage.getItem(STORAGE_KEY), raw, 'loading must not overwrite saved data');
    });
  }

  it('handles exceptions while reading storage', () => {
    const loaded = loadIssues({ getItem() { throw new Error('blocked'); } });
    assert.deepEqual(loaded.issues, seedIssues());
    assert.match(loaded.warning, /unavailable/);
  });

  for (const storage of [undefined, null, {}]) {
    it(`handles unavailable storage: ${String(JSON.stringify(storage))}`, () => {
      const loaded = loadIssues(storage);
      assert.deepEqual(loaded.issues, seedIssues());
      assert.match(loaded.warning, /unavailable/);
    });
  }

  it('creates independent fallback records on repeated failed loads', () => {
    const first = loadIssues(undefined);
    first.issues[0].title = 'Changed';
    assert.deepEqual(loadIssues(undefined).issues, seedIssues());
  });
});

describe('saveIssues', () => {
  it('serializes the board under the application storage key', () => {
    const issues = frozenIssues();
    const storage = memoryStorage();
    assert.equal(saveIssues(storage, issues), true);
    assert.equal(storage.getItem(STORAGE_KEY), JSON.stringify(issues));
  });

  it('round-trips Unicode, quotes, and HTML-like titles', () => {
    const issues = addIssue([], 'Fix "search" <b>café 🛠</b>', 'Low');
    const storage = memoryStorage();
    assert.equal(saveIssues(storage, issues), true);
    assert.deepEqual(loadIssues(storage), { issues, warning: '' });
  });

  it('replaces previously saved issues with an empty board', () => {
    const storage = memoryStorage(JSON.stringify(seedIssues()));
    assert.equal(saveIssues(storage, []), true);
    assert.deepEqual(loadIssues(storage), { issues: [], warning: '' });
  });

  it('returns false when storage throws a quota error', () => {
    assert.equal(saveIssues({ setItem() { throw new Error('quota'); } }, seedIssues()), false);
  });

  for (const storage of [undefined, null, {}]) {
    it(`returns false for unavailable storage: ${String(JSON.stringify(storage))}`, () => {
      assert.equal(saveIssues(storage, []), false);
    });
  }
});
