import type { ReactNode } from 'react';
import type { Locale } from './locale';
import './drill-frame.css';

const words = {
  en: { question: 'Question', correct: 'Correct', submit: 'Check answer', next: 'Next question', reset: 'Restart round' },
  'zh-CN': { question: '题目', correct: '答对', submit: '提交答案', next: '下一题', reset: '重开本轮' },
} as const;

interface DrillFrameProps {
  locale: Locale;
  title: string;
  number: number;
  answered: number;
  correct: number;
  controls: ReactNode;
  showScore?: boolean;
  resetLabel?: string;
  feedback?: ReactNode;
  canSubmit: boolean;
  onSubmit: () => void;
  onNext: () => void;
  onReset: () => void;
  children: ReactNode;
}

export function DrillFrame({ locale, title, number, answered, correct, controls, feedback, canSubmit, showScore = true, resetLabel, onSubmit, onNext, onReset, children }: DrillFrameProps) {
  const c = words[locale];
  return <main className="site-width drill-page" id="main-content" tabIndex={-1}>
    <div className="drill-header">
      <h1>{title}</h1>
      <div className="drill-progress" aria-live="polite"><span>{c.question} <strong>{number}</strong></span>{showScore && <span>{c.correct} <strong>{correct}/{answered}</strong></span>}</div>
    </div>
    <section className="drill-controls">{controls}<button onClick={onReset}>{resetLabel ?? c.reset}</button></section>
    {children}
    <section className="note-panel drill-submit">
      <div>{feedback}</div>
      {feedback ? <button className="drill-primary" onClick={onNext}>{c.next}</button>
        : <button className="drill-primary" disabled={!canSubmit} onClick={onSubmit}>{c.submit}</button>}
    </section>
  </main>;
}
