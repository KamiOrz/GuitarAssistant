export type RoutineStep = {
  readonly id: number;
  readonly label: string;
  readonly measure: 'time' | 'rounds';
  readonly amount: number;
  readonly tool: string;
};

export type RoutineProgress = {
  readonly index: number;
  readonly remaining: number;
  readonly deadline: number | null;
  readonly phase: 'running' | 'paused' | 'finished';
};

function enter(steps: readonly RoutineStep[], index: number, now: number, phase: 'running' | 'paused'): RoutineProgress {
  const step = steps[index];
  if (!step) return { index, remaining: 0, deadline: null, phase: 'finished' };
  return { index, remaining: step.amount, deadline: step.measure === 'time' && phase === 'running' ? now + step.amount : null, phase };
}

export function startRoutine(steps: readonly RoutineStep[], now: number) {
  return enter(steps, 0, now, 'running');
}

export function advanceRoutine(steps: readonly RoutineStep[], previous: RoutineProgress, now: number) {
  let state = previous;
  while (state.phase === 'running' && state.deadline !== null && now >= state.deadline) {
    state = enter(steps, state.index + 1, state.deadline, 'running');
  }
  if (state.phase === 'running' && state.deadline !== null) {
    const remaining = state.deadline - now;
    if (state.remaining !== remaining) state = { ...state, remaining };
  }
  return state;
}

export function pauseRoutine(steps: readonly RoutineStep[], previous: RoutineProgress, now: number): RoutineProgress {
  const state = advanceRoutine(steps, previous, now);
  return state.phase === 'running' ? { ...state, deadline: null, phase: 'paused' } : state;
}

export function resumeRoutine(steps: readonly RoutineStep[], state: RoutineProgress, now: number): RoutineProgress {
  if (state.phase !== 'paused') return state;
  return { ...state, deadline: steps[state.index]?.measure === 'time' ? now + state.remaining : null, phase: 'running' };
}

export function skipRoutineStep(steps: readonly RoutineStep[], previous: RoutineProgress, now: number): RoutineProgress {
  const state = advanceRoutine(steps, previous, now);
  return state.phase === 'finished' ? state : enter(steps, state.index + 1, now, state.phase);
}

export function completeRoutineRound(steps: readonly RoutineStep[], state: RoutineProgress, now: number): RoutineProgress {
  if (state.phase !== 'running' || steps[state.index]?.measure !== 'rounds') return state;
  return state.remaining > 1 ? { ...state, remaining: state.remaining - 1 } : enter(steps, state.index + 1, now, 'running');
}

export function moveRoutineStep(steps: readonly RoutineStep[], from: number, into: number) {
  if (from === into || from < 0 || into < 0 || from >= steps.length || into >= steps.length) return steps;
  const result = [...steps];
  const [step] = result.splice(from, 1);
  result.splice(into, 0, step);
  return result;
}
