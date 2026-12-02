import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import type { Locale } from './locale';
import { fretInlayCount, positionKey, type Instrument, type StringPosition } from './music/fretboard';
import { formatPitch, type SpelledPitch } from './music/pitch';
import './fretboard.css';

const labels = {
  en: { string: 'String', capo: 'Capo', mutedByCapo: 'Behind capo' },
  'zh-CN': { string: '弦', capo: '变调夹', mutedByCapo: '变调夹后方' },
};

export type FretboardMark = { label: string; detail?: string; tonic?: boolean; region?: 'current' | 'adjacent' | 'shared' };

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
  firstFret?: number;
  lastFret: number;
  stringCount: number;
  capo: number;
  pitches: ReadonlyMap<string, SpelledPitch>;
  selection: StringPosition | null;
  matchKeys?: ReadonlySet<string>;
  leftHanded?: boolean;
  showInlays?: boolean;
  showNotes?: boolean;
  hidePitch?: boolean;
  marks?: ReadonlyMap<string, FretboardMark>;
  boardRef?: RefObject<HTMLDivElement | null>;
  onSelect: (position: StringPosition, pitch: SpelledPitch) => void;
}

export function FretboardGrid({
  locale, title, instrument, fretCount, firstFret = 0, lastFret, stringCount, capo, pitches,
  selection, matchKeys, leftHanded = false, showInlays = true, showNotes = false, hidePitch = false, marks, boardRef, onSelect,
}: FretboardGridProps) {
  const copy = labels[locale];
  const fallbackRef = useRef<HTMLDivElement>(null);
  const gridRef = boardRef ?? fallbackRef;
  const [focusPosition, setFocusPosition] = useState<StringPosition | null>(null);
  const strings = Array.from({ length: stringCount }, (_, index) => index + 1);
  const frets = Array.from({ length: lastFret - firstFret + 1 }, (_, index) => leftHanded ? lastFret - index : firstFret + index);
  const fretInlays = new Map(frets.map((fret) => [fret, showInlays ? fretInlayCount(instrument, fretCount, fret) : 0]));
  const centerGap = stringCount / 2;
  const selectedKey = selection ? positionKey(selection) : null;
  const isPlayable = (position: StringPosition) => {
    const key = positionKey(position);
    return position.string >= 1 && position.string <= stringCount && position.fret >= firstFret
      && position.fret <= lastFret && pitches.has(key) && (!marks || marks.has(key));
  };
  const markedPositions = marks && strings.flatMap((string) => frets.map((fret) => ({ string, fret })))
    .filter(isPlayable);
  const defaultPosition = marks ? markedPositions?.find((position) => marks.get(positionKey(position))?.tonic) ?? markedPositions?.[0]
    : { string: 1, fret: Math.max(firstFret, capo) };
  const tabPosition = focusPosition && isPlayable(focusPosition) ? focusPosition : defaultPosition;

  useEffect(() => {
    if (gridRef.current) gridRef.current.scrollLeft = leftHanded ? gridRef.current.scrollWidth : 0;
  }, [gridRef, leftHanded, firstFret]);

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, position: StringPosition) {
    const { string, fret } = position;
    let stringStep = 0;
    let fretStep = 0;
    switch (event.key) {
      case 'ArrowLeft': fretStep = leftHanded ? 1 : -1; break;
      case 'ArrowRight': fretStep = leftHanded ? -1 : 1; break;
      case 'ArrowUp': stringStep = -1; break;
      case 'ArrowDown': stringStep = 1; break;
      case 'Home': case 'End': {
        event.preventDefault();
        const row = event.key === 'Home' ? frets : [...frets].reverse();
        const match = row.find((value) => isPlayable({ string, fret: value }));
        if (match !== undefined) focusFretCell(gridRef.current, { string, fret: match });
        return;
      }
      default: return;
    }
    event.preventDefault();
    for (let next = { string: string + stringStep, fret: fret + fretStep };
      next.string >= 1 && next.string <= stringCount && next.fret >= firstFret && next.fret <= lastFret;
      next = { string: next.string + stringStep, fret: next.fret + fretStep }) {
      if (isPlayable(next)) { focusFretCell(gridRef.current, next); break; }
      if (!marks) break;
    }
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
                const mark = marks?.get(key);
                const active = key === selectedKey;
                const matched = matchKeys?.has(key) ?? false;
                const inlay = fretInlays.get(fret);
                const showInlay = (inlay === 1 && string === centerGap) ||
                  (inlay === 2 && Math.abs(string - centerGap) === 1);
                return <td key={fret} data-nut={fret === 0} data-capo={capo > 0 && fret === capo} data-covered={!pitch}>
                  {showInlay && <span className="fretboard-inlay" data-fret={fret} aria-hidden="true" />}
                  {pitch && (!marks || mark) ? <button
                    type="button"
                    data-position={key}
                    data-match={matched}
                    data-tone-region={mark?.region}
                    data-tonic={mark?.tonic}
                    aria-pressed={active}
                    aria-label={`${stringName(string, locale)} · ${fretName(fret, capo, locale)}${hidePitch ? '' : ` · ${formatPitch(pitch)}`}${mark?.detail ? ` · ${mark.detail}` : ''}`}
                    tabIndex={tabPosition && key === positionKey(tabPosition) ? 0 : -1}
                    onFocus={() => setFocusPosition(position)}
                    onKeyDown={(event) => moveFocus(event, position)}
                    onClick={() => onSelect(position, pitch)}
                  ><span>{mark ? mark.label : hidePitch ? active ? '●' : '' : active || matched || showNotes ? formatPitch(pitch) : ''}</span></button>
                    : !pitch && <span className="fretboard-covered" aria-label={copy.mutedByCapo}>·</span>}
                </td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
