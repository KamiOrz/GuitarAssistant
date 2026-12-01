import { useEffect, useRef, useState } from 'react';
import type { Locale } from './locale';
import { advanceRoutine, completeRoutineRound, moveRoutineStep, pauseRoutine, resumeRoutine, skipRoutineStep, startRoutine, type RoutineProgress, type RoutineStep } from './music/practice-routine';
import { navPages, type SiteCopy } from './siteCopy';
import './practice-routine.css';

const copy = {
  en: { defaults: ['Warm-up', 'Strumming', 'Song practice'], current: 'Now practicing', upcoming: 'Next', ready: 'Ready', paused: 'Paused',
    finished: 'Routine complete', start: 'Start', again: 'Start again', stop: 'Stop', pause: 'Pause', resume: 'Resume', skip: 'Skip step',
    round: 'Complete a round', remaining: 'rounds left', open: 'Open tool', editor: 'Practice steps', name: 'Task', mode: 'Finish by',
    time: 'Time', rounds: 'Rounds', amount: 'Amount', unit: 'Unit', seconds: 'Seconds', minutes: 'Minutes', tool: 'Tool', none: 'No tool',
    add: 'Add step', newStep: 'New step', up: 'Move up', down: 'Move down', remove: 'Remove step', drag: 'Drag to reorder' },
  'zh-CN': { defaults: ['热身', '扫弦', '曲目练习'], current: '当前练习', upcoming: '下一项', ready: '就绪', paused: '已暂停',
    finished: '本轮练琴完成', start: '开始练琴', again: '再练一轮', stop: '停止', pause: '暂停', resume: '继续', skip: '跳过这项',
    round: '完成一轮', remaining: '轮剩余', open: '打开工具', editor: '练习步骤', name: '任务名称', mode: '完成条件',
    time: '计时', rounds: '轮数', amount: '数量', unit: '时间单位', seconds: '秒', minutes: '分钟', tool: '工具', none: '无关联工具',
    add: '添加步骤', newStep: '新步骤', up: '上移', down: '下移', remove: '移除步骤', drag: '拖动排序' },
} as const;

const toolKeys = Object.values(navPages).flat().filter((key) => key !== 'practice-routine');

function initialSteps(): readonly RoutineStep[] {
  return [
    { id: 0, label: '', measure: 'time', amount: 120000, tool: 'metronome' },
    { id: 1, label: '', measure: 'time', amount: 180000, tool: 'strum-practice' },
    { id: 2, label: '', measure: 'rounds', amount: 3, tool: '' },
  ];
}

function countdown(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function PracticeRoutine({ locale, site, title, href }: { locale: Locale; site: SiteCopy; title: string; href: (target: string) => string }) {
  const c = copy[locale];
  const [steps, setSteps] = useState(initialSteps);
  const [state, setState] = useState<RoutineProgress | null>(null);
  const [units, setUnits] = useState<Record<number, 'minutes' | 'seconds'>>({});
  const dragged = useRef<number | null>(null);
  const nextId = useRef(3);
  const current = steps[state?.index ?? 0];
  const next = steps[(state?.index ?? 0) + 1];
  const active = state?.phase === 'running' || state?.phase === 'paused';
  const finished = state?.phase === 'finished';
  const timed = state?.phase === 'running' && state.deadline !== null;
  const labelOf = (step: RoutineStep) => step.label || c.defaults[step.id] || c.newStep;

  useEffect(() => {
    if (!timed) return;
    const tick = () => setState((previous) => previous ? advanceRoutine(steps, previous, performance.now()) : null);
    const timer = window.setInterval(tick, 125);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [steps, timed]);

  function change(action: (steps: readonly RoutineStep[], state: RoutineProgress, now: number) => RoutineProgress) {
    setState((previous) => previous ? action(steps, previous, performance.now()) : previous);
  }

  function edit(id: number, patch: Partial<RoutineStep>) {
    if (active) return;
    setState(null);
    setSteps((previous) => previous.map((step) => step.id === id ? { ...step, ...patch } : step));
  }

  function move(from: number, into: number) {
    if (active) return;
    setState(null);
    setSteps((previous) => moveRoutineStep(previous, from, into));
  }

  function append() {
    setState(null);
    const id = nextId.current++;
    setSteps((previous) => [...previous, { id, label: '', measure: 'time', amount: 60000, tool: '' }]);
  }

  return <main className="site-width routine-page" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="routine-panel routine-deck" aria-label={c.current}>
      <div className="routine-head"><div><small>{finished ? c.finished : state?.phase === 'paused' ? c.paused : active ? c.current : c.ready}</small>
        <h2>{current ? labelOf(current) : c.finished}</h2>
      </div><strong className="routine-readout">{current?.measure === 'rounds' ? state?.remaining ?? current.amount : countdown(current ? state?.remaining ?? current.amount : 0)}</strong></div>
      {current && <div className="routine-head">
        <small>{current.measure === 'rounds' ? c.remaining : c.time} · {(state?.index ?? 0) + 1} / {steps.length}</small>
        {next && <small>{c.upcoming} · {labelOf(next)}</small>}
      </div>}
      {current && <progress className="routine-progress" aria-label={labelOf(current)} max={current.amount} value={current.amount - (state?.remaining ?? current.amount)} />}
      <div className="routine-actions">
        {!active && <button type="button" className="routine-gold" onClick={() => setState(startRoutine(steps, performance.now()))}>{finished ? c.again : c.start}</button>}
        {state?.phase === 'running' && <button type="button" className="routine-gold" onClick={() => change(pauseRoutine)}>{c.pause}</button>}
        {state?.phase === 'paused' && <button type="button" className="routine-gold" onClick={() => change(resumeRoutine)}>{c.resume}</button>}
        {active && current?.measure === 'rounds' && <button type="button" disabled={state.phase === 'paused'} onClick={() => change(completeRoutineRound)}>{c.round}</button>}
        {active && <><button type="button" onClick={() => change(skipRoutineStep)}>{c.skip}</button><button type="button" onClick={() => setState(null)}>{c.stop}</button></>}
        {current?.tool && <a href={href(current.tool + '/')} target="_blank" rel="noopener">{c.open} ↗</a>}
      </div>
    </section>

    <section className="routine-panel">
      <div className="routine-head"><h2>{c.editor}</h2><button type="button" disabled={active || steps.length >= 16} onClick={append}>{c.add}</button></div>
      <ol className="routine-list">{steps.map((step, index) => {
        const unit = units[step.id] ?? 'minutes';
        const multiplier = step.measure === 'rounds' ? 1 : unit === 'minutes' ? 60000 : 1000;
        const limit = step.measure === 'rounds' ? 99 : unit === 'minutes' ? 120 : 7200;
        return <li key={step.id} data-active={active && state.index === index}
          onDragOver={(event) => { if (!active && dragged.current !== null) event.preventDefault(); }}
          onDrop={(event) => { event.preventDefault(); const from = dragged.current; dragged.current = null; if (from !== null) move(from, index); }}>
          <div className="routine-row-head"><strong>{String(index + 1).padStart(2, '0')}</strong>
            <span draggable={!active} aria-label={c.drag} title={c.drag}
              onDragStart={(event) => { dragged.current = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(step.id)); }}
              onDragEnd={() => { dragged.current = null; }}>⠿</span>
          </div>
          <fieldset disabled={active} className="routine-fields">
            <label>{c.name}<input maxLength={64} value={step.label} placeholder={labelOf(step)} onChange={(event) => edit(step.id, { label: event.target.value })} /></label>
            <label>{c.mode}<select value={step.measure} onChange={(event) => {
              const measure = event.target.value as RoutineStep['measure']; edit(step.id, { measure, amount: measure === 'time' ? 60000 : 3 });
            }}><option value="time">{c.time}</option><option value="rounds">{c.rounds}</option></select></label>
            <label>{c.amount}<input key={multiplier} type="number" min={step.measure === 'time' && unit === 'minutes' ? 0.02 : 1} max={limit}
              step={step.measure === 'time' && unit === 'minutes' ? 'any' : 1} defaultValue={step.amount / multiplier}
              onBlur={(event) => {
                const input = event.currentTarget;
                const value = input.valueAsNumber;
                if (Number.isFinite(value)) {
                  const amount = multiplier === 1 ? Math.max(1, Math.min(limit, Math.round(value))) : Math.max(1000, Math.min(limit * multiplier, Math.round(value * multiplier)));
                  if (amount !== step.amount) edit(step.id, { amount });
                  input.value = String(amount / multiplier);
                } else input.value = String(step.amount / multiplier);
              }} /></label>
            {step.measure === 'time' && <label>{c.unit}<select value={unit} onChange={(event) => setUnits({ ...units, [step.id]: event.target.value as typeof unit })}>
              <option value="minutes">{c.minutes}</option><option value="seconds">{c.seconds}</option>
            </select></label>}
            <label>{c.tool}<select value={step.tool} onChange={(event) => edit(step.id, { tool: event.target.value })}>
              <option value="">{c.none}</option>{toolKeys.map((key) => <option value={key} key={key}>{key === 'fretboard' ? site.fretboardTitle : key === 'capo' ? site.capo.name : site.tools[key].name}</option>)}
            </select></label>
          </fieldset>
          <div className="routine-actions">
            <button type="button" aria-label={`${c.up} ${index + 1}`} disabled={active || index === 0} onClick={() => move(index, index - 1)}>↑</button>
            <button type="button" aria-label={`${c.down} ${index + 1}`} disabled={active || index === steps.length - 1} onClick={() => move(index, index + 1)}>↓</button>
            <button type="button" aria-label={`${c.remove} ${index + 1}`} disabled={active || steps.length === 1} onClick={() => {
              setState(null); setSteps((previous) => previous.filter((item) => item.id !== step.id));
            }}>×</button>
          </div>
        </li>;
      })}</ol>
    </section>
  </main>;
}
