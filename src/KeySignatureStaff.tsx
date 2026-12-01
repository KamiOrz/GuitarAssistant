import { signatureMarks, type Clef } from './music/key-signatures';

const clefGlyph: Record<Clef, string> = { treble: '𝄞', bass: '𝄢', alto: '𝄡', tenor: '𝄡' };

export function KeySignatureStaff({ marks, clef, label }: { marks: ReturnType<typeof signatureMarks>; clef: Clef; label: string }) {
  return <div className="circle-staff" role="img" aria-label={label} data-clef={clef}>
    <div className="circle-staff-lines" aria-hidden="true">
      {Array.from({ length: 5 }, (_, line) => <span key={line} style={{ top: line * 10 }} />)}
      <b>{clefGlyph[clef]}</b>
      {marks.map(({ name, sign, step }, index) => <em key={name} style={{ left: 57 + 18 * index, top: step * 5 }}>{sign}</em>)}
    </div>
  </div>;
}
