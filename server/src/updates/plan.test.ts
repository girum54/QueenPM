import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plan, type Board } from './plan';

const empty: Board = { people: [], sprints: [], tasks: [], eventKeys: new Set() };
const base = { repo: 'x/y', scannedUntil: '2026-12-11T12:00:00Z' };

test('first update seeds people, sprint and tasks', () => {
  const p = plan(
    {
      ...base,
      people: [{ name: 'Girum', github: 'girum54' }],
      sprint: { name: 'Sprint 1', start: '2026-12-07', days: 14 },
      tasks: [
        { code: 'A1', title: 'Daily updates', status: 'review', owner: 'girum54', points: 3 },
        { code: 'A2', title: 'Scan', parent: 'A1' },
      ],
      events: [{ key: 'github:pr:1:opened', source: 'github', task: 'A1', emphasis: 'Review', at: '2026-12-11T09:00:00Z' }],
    },
    empty,
  );
  assert.deepEqual(p.problems, []);
  assert.equal(p.people.add.length, 1);
  assert.match(p.sprint!.change, /new/);
  assert.deepEqual(p.created.map((t) => t.code), ['A1', 'A2']);
  assert.equal((p.created[0].values as any).ownerName, 'Girum');
  assert.equal(p.newEvents.length, 1);
});

test('only real differences count, and repeats change nothing', () => {
  const board: Board = {
    people: [{ id: 'p1', name: 'Girum', githubLogin: 'girum54' }],
    sprints: [],
    tasks: [{
      id: 't1', code: 'A1', title: 'Daily updates', description: null, status: 'in_progress', epic: null,
      points: 3, ownerId: 'p1', sprintId: null, parentCode: null, due: null, branch: 'feat/a1',
      prNumber: null, prTitle: null, prUrl: null, prTarget: null, prSummary: null, prAdded: null,
      prRemoved: null, blockedReason: null, finishedAt: null,
    }],
    eventKeys: new Set(['k1']),
  };
  const same = plan({ ...base, tasks: [{ code: 'A1', status: 'in_progress', owner: 'Girum', branch: 'feat/a1' }], events: [{ key: 'k1', source: 'github', emphasis: 'x', at: base.scannedUntil }] }, board);
  assert.equal(same.unchanged, 1);
  assert.equal(same.changed.length, 0);
  assert.equal(same.eventsAlready, 1);

  const moved = plan({ ...base, tasks: [{ code: 'A1', status: 'stage', pr: { number: 7, title: 'scan' } }] }, board);
  assert.deepEqual(moved.changed[0].changes, ['status: in_progress → stage', 'PR: none → #7 scan']);
  assert.ok(moved.changed[0].set.finishedAt instanceof Date);
});

test('mistakes are reported, not written', () => {
  const p = plan({ ...base, tasks: [{ code: 'B1', status: 'review' }, { code: 'B2', title: 'x', owner: 'Nobody' }] }, empty);
  assert.deepEqual(p.problems, ['B1: new task needs a "title".', 'B2: no person "Nobody". Add them under "people".']);
});
