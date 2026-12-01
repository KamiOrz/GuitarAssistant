import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceRoutine, completeRoutineRound, moveRoutineStep, pauseRoutine, resumeRoutine, skipRoutineStep, startRoutine } from '../src/music/practice-routine.ts';

const steps = [
  { id: 0, label: 'Warm-up', measure: 'time', amount: 120000, tool: 'metronome' },
  { id: 1, label: 'Strumming', measure: 'time', amount: 180000, tool: 'strum-practice' },
  { id: 2, label: 'Song', measure: 'rounds', amount: 2, tool: '' },
];

test('paused timed practice preserves remaining time and continues into the next step', () => {
  let state = startRoutine(steps, 1000);
  state = skipRoutineStep(steps, state, 7000);
  state = pauseRoutine(steps, state, 17000);
  assert.deepEqual(state, { index: 1, remaining: 170000, deadline: null, phase: 'paused' });
  assert.equal(advanceRoutine(steps, state, 500000), state);
  state = resumeRoutine(steps, state, 501000);
  assert.equal(state.deadline, 671000);
  assert.equal(advanceRoutine(steps, state, 671000).index, 2);
});

test('background catch-up advances timed steps while preserving required manual rounds', () => {
  const started = startRoutine(steps, 0);
  let state = advanceRoutine(steps, started, 400000);
  assert.deepEqual(state, { index: 2, remaining: 2, deadline: null, phase: 'running' });
  assert.equal(completeRoutineRound(steps, pauseRoutine(steps, state, 400000), 400001).remaining, 2);
  state = completeRoutineRound(steps, state, 400003);
  assert.equal(state.remaining, 1);
  state = completeRoutineRound(steps, state, 400005);
  assert.equal(state.phase, 'finished');
});

test('reordering retains task identity and skipping a paused step keeps the pause', () => {
  const reordered = moveRoutineStep(steps, 2, 1);
  assert.deepEqual(reordered.map(({ id }) => id), [0, 2, 1]);
  const state = skipRoutineStep(reordered, pauseRoutine(reordered, startRoutine(reordered, 0), 1000), 3000);
  assert.deepEqual(state, { index: 1, remaining: 2, deadline: null, phase: 'paused' });
});
