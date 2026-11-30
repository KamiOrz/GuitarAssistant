import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import type { Locale } from './locale';
import { fretInlayCount, positionKey, type Instrument, type StringPosition } from './music/fretboard';
import { formatPitch, type SpelledPitch } from './music/pitch';
import './fretboard.css';

const labels = {
  en: { string: 'String', capo: 'Capo', mutedByCapo: 'Behind capo' },
  'zh-CN': { string: '弦', capo: '变调夹', mutedByCapo: '变调夹后方' },
};

export function fretName(fret: number, capo: number, locale: Locale) {
  if (fret === capo) {
    return locale === 'zh-CN' ? (capo ? '夹后空弦' : '空弦') : (capo ? 'Open at capo' : 'Open');
  }
  return locale === 'zh-CN' ? `${fret} 品` : `Fret ${fret}`;
}

export function stringName(string: number, locale: Locale) {
  return locale === 'zh-CN' ? `${string} 弦` : `String ${string}`;
}

export function focusFretCell(board: HTMLDivElement | null, position: StringPosition) {
  const cell = board?.querySelector<HTMLButtonElement>(`[data-position="${positionKey(position)}"]`);
  cell?.focus({ preventScroll: true });
  cell?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

interface FretboardGridProps {
  locale: Locale;
  title: string;
  instrument: Instrument;
  fretCount: number;
  lastFret: number;
  stringCount: number;
  capo: number;
  pitches: ReadonlyMap<string, SpelledPitch>;
  selection: StringPosition | null;
  matchKeys?: ReadonlySet<string>;
  leftHanded?: boolean;
  showNotes?: boolean;
  boardRef?: RefObject<HTMLDivElement | null>;
  onSelect: (position: StringPosition, pitch: SpelledPitch) => void;
}

export function FretboardGrid({
  locale, title, instrument, fretCount, lastFret, stringCount, capo, pitches,
  selection, matchKeys, leftHanded = false, showNotes = false, boardRef, onSelect,
}: FretboardGridProps) {
  const copy = labels[locale];
  const fallbackRef = useRef<HTMLDivElement>(null);
  const gridRef = boardRef ?? fallbackRef;
  const [focusPosition, setFocusPosition] = useState<StringPosition | null>(null);
  const strings = Array.from({ length: stringCount }, (_, index) => index + 1);
  const frets = Array.from({ length: lastFret + 1 }, (_, index) => leftHanded ? lastFret - index : index);
  const fretInlays = new Map(frets.map((fret) => [fret, fretInlayCount(instrument, fretCount, fret)]));
  const centerGap = stringCount / 2;
  const selectedKey = selection ? positionKey(selection) : null;
  const tabPosition = focusPosition && focusPosition.fret <= lastFret && pitches.has(positionKey(focusPosition))
    ? focusPosition : { string: 1, fret: capo };

  useEffect(() => {
    if (gridRef.current) gridRef.current.scrollLeft = leftHanded ? gridRef.current.scrollWidth : 0;
  }, [gridRef, leftHanded]);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, position: StringPosition) {
    const { string, fret } = position;
    let next: StringPosition;
    switch (event.key) {
      case 'ArrowLeft': next = { string, fret: fret + (leftHanded ? 1 : -1) }; break;
      case 'ArrowRight': next = { string, fret: fret + (leftHanded ? -1 : 1) }; break;
      case 'ArrowUp': next = { string: string - 1, fret }; break;
      case 'ArrowDown': next = { string: string + 1, fret }; break;
      case 'Home': next = { string, fret: leftHanded ? lastFret : capo }; break;
      case 'End': next = { string, fret: leftHanded ? capo : lastFret }; break;
      default: return;
    }
    event.preventDefault();
    if (next.fret <= lastFret && pitches.has(positionKey(next))) focusFretCell(gridRef.current, next);
  }

  return (
    <div className="fretboard-scroller" ref={gridRef}>
      <table className="interactive-neck" data-left-handed={leftHanded} role="grid" aria-label={title}>
        <thead>
          <tr>
            <th scope="col">{copy.string}</th>
            {frets.map((fret) => <th key={fret} scope="col" data-marked={fretInlays.get(fret) !== 0} data-capo={capo > 0 && fret === capo}>
              {fret}{capo > 0 && fret === capo && <span className="capo-caption">{copy.capo}</span>}
            </th>)}
          </tr>
        </thead>
        <tbody>
          {strings.map((string) => (
            <tr key={string}>
              <th scope="row">
                <span>{string}</span><strong>{formatPitch(pitches.get(positionKey({ string, fret: capo }))!)}</strong>
              </th>
              {frets.map((fret) => {
                const position = { string, fret };
                const key = positionKey(position);
                const pitch = pitches.get(key);
                const active = key === selectedKey;
                const matched = matchKeys?.has(key) ?? false;
                const inlay = fretInlays.get(fret);
                const showInlay = (inlay === 1 && string === centerGap) ||
                  (inlay === 2 && Math.abs(string - centerGap) === 1);
                return <td key={fret} data-nut={fret === 0} data-capo={capo > 0 && fret === capo} data-covered={!pitch}>
                  {showInlay && <span className="fretboard-inlay" data-fret={fret} aria-hidden="true" />}
                  {pitch ? <button
                    type="button"
                    data-position={key}
                    data-match={matched}
                    aria-pressed={active}
                    aria-label={`${stringName(string, locale)} · ${fretName(fret, capo, locale)} · ${formatPitch(pitch)}`}
                    tabIndex={key === positionKey(tabPosition) ? 0 : -1}
                    onFocus={() => setFocusPosition(position)}
                    onKeyDown={(event) => moveFocus(event, position)}
                    onClick={() => onSelect(position, pitch)}
                  ><span>{active || matched || showNotes ? formatPitch(pitch) : ''}</span></button>
                    : <span className="fretboard-covered" aria-label={copy.mutedByCapo}>·</span>}
                </td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
