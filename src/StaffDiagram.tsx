import { Fragment } from 'react';
import { staffStep, type ReferenceClef } from './music/note-reference';
import type { SpelledPitch } from './music/pitch';
import './staff-diagram.css';

const clefs = { guitar: '𝄞', treble: '𝄞', bass: '𝄢', alto: '𝄡', tenor: '𝄡' };
const clefAnchor = { guitar: 2, treble: 2, bass: 6, alto: 4, tenor: 6 };
const signs = ['𝄫', '♭', '♮', '♯', '𝄪'];

export function StaffDiagram({ clef, notes, range, label, onChange, stacked = false }: {
  clef: ReferenceClef; notes: readonly SpelledPitch[]; range: readonly [number, number]; label: string; stacked?: boolean; onChange?: (step: number) => void;
}) {
  const [lowest, highest] = range;
  const bottom = Math.min(-3, lowest - 1);
  const top = Math.max(11, highest + 1);
  const unit = 152 / (top - bottom);
  const y = (step: number) => 16 + (top - step) * unit;
  const clefSize = unit * (clef === 'guitar' || clef === 'treble' ? 6.3 : 5.2);
  const line = notes.length ? staffStep(notes[0], clef) : undefined;
  const renderLines = <>
    {[0, 2, 4, 6, 8].map((step) => <span key={step} className="note-staff-line" style={{ top: y(step) }} />)}
    <b className="sight-clef" data-clef={clef} style={{ top: y(clefAnchor[clef]), fontSize: clefSize }}>{clefs[clef]}{clef === 'guitar' && <sub>8</sub>}</b>
    {notes.map((note, index) => {
      const line = staffStep(note, clef);
      const previous = index > 0 ? staffStep(notes[index - 1], clef) : Infinity;
      const x = stacked ? 60 : notes.length === 1 ? 60 : 43 + index * 28;
      const displacement = stacked && Math.abs(line - previous) === 1 ? 9 : 0;
      const ledger = Array.from({ length: Math.abs(line) + 1 }, (_, i) => i * 2 * Math.sign(line))
        .filter((step) => line < 0 ? step <= -2 && step >= line : step >= 10 && step <= line);
      return <Fragment key={index}>
        {ledger.map((step) => <span key={step} className="note-ledger" style={{ top: y(step), left: `calc(${x}% - ${18 - displacement}px)` }} />)}
        <span className="note-headmark" style={{ top: y(line), left: `calc(${x}% - ${31 - displacement}px)` }}>
          {note.accidental === 0 ? '' : signs[note.accidental + 2]}
        </span>
      </Fragment>;
    })}
  </>;
  const choose = (step: number) => onChange?.(Math.min(highest, Math.max(lowest, step)));
  if (!onChange) return <div className="note-staff sight-staff" role="img" aria-label={label}>{renderLines}</div>;
  return <button type="button" className="note-staff sight-staff" aria-label={label}
    onClick={(event) => choose(event.detail ? Math.round(top - (event.clientY - event.currentTarget.getBoundingClientRect().top - 17) / unit) : line ?? 4)}
    onKeyDown={(event) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        choose((line ?? 4) + (event.key === 'ArrowUp' ? 1 : -1));
      }
    }}>{renderLines}</button>;
}
