import { useId, useRef, useState, type PointerEvent } from 'react';
import { fretName, stringName } from './FretboardGrid';
import type { Locale } from './locale';
import { positionKey, type FretboardNote, type StringPosition } from './music/fretboard';
import { fretBounds, fretPoint, nearestString, stringY, viewBounds, type GuitarScene, type GuitarView, type Point } from './music/guitar-stage';
import { formatPitch, type SpelledPitch } from './music/pitch';
import { sweptStrings } from './music/virtual-instruments';

type StageProps = {
  scene: GuitarScene;
  view: GuitarView;
  portrait: boolean;
  mirror: boolean;
  capo: number;
  first: number;
  last: number;
  count: number;
  locale: Locale;
  siteRoot: string;
  title: string;
  pitches: ReadonlyMap<string, SpelledPitch>;
  held: ReadonlyMap<number, FretboardNote>;
  current: StringPosition | null;
  showShape: boolean;
  active: ReadonlySet<string>;
  onFret: (position: StringPosition, pitch: SpelledPitch) => void;
  onSweep: (strings: number[]) => void;
  onResume: () => void;
};

function GuitarArt({ scene, siteRoot, view }: Pick<StageProps, 'scene' | 'siteRoot' | 'view'>) {
  const [fallback, setFallback] = useState(false);
  const clip = useId();
  const root = `${siteRoot}instrument-photos`;
  if (scene.legacy) {
    const { clip: outline, scale } = scene.legacy;
    return <>
      <defs><clipPath id={clip}><polygon points={outline} /></clipPath></defs>
      <g transform={`matrix(0 ${-scale} 1 0 0 ${300 * scale})`}>
        <image href={`${root}/${scene.id}.webp`} width={300} height={600} preserveAspectRatio="none" clipPath={`url(#${clip})`} />
      </g>
    </>;
  }
  const avif = scene.id === 'steel' && view === 'whole'
    ? `${root}/steel-2400.avif 1x, ${root}/steel.avif 2x` : `${root}/${scene.id}.avif`;
  return <foreignObject width={scene.size[0]} height={scene.size[1]} className="guitar-picture">
    <picture>
      {!fallback && <source type="image/avif" srcSet={avif} />}
      <img src={`${root}/${scene.id}.webp`} alt="" draggable={false} onError={() => setFallback(true)} />
    </picture>
  </foreignObject>;
}

export function GuitarStage(props: StageProps) {
  const { scene, view, portrait, mirror, first, last, count, capo, locale, title, siteRoot, pitches, held, current, showShape, active, onFret, onSweep, onResume } = props;
  const surface = useRef<SVGGElement>(null);
  const drag = useRef(new Map<number, number>());
  const strings = Array.from({ length: count }, (_, index) => index + 1);
  const [x, y, width, height] = viewBounds(scene, view, first, last, portrait);
  const [, imageHeight] = scene.size;
  const box = portrait ? [mirror ? y : imageHeight - y - height, x, height, width] : [x, y, width, height];
  const transform = portrait ? (mirror ? 'matrix(0 1 1 0 0 0)' : `matrix(0 1 -1 0 ${imageHeight} 0)`)
    : (mirror ? `matrix(-1 0 0 1 ${2 * x + width} 0)` : undefined);
  const project = ([px, py]: Point): Point => portrait ? [mirror ? py : imageHeight - py, px] : [mirror ? 2 * x + width - px : px, py];
  const visibleFrets = view === 'strings' ? [] : Array.from({ length: (view === 'whole' ? scene.frets.length : last) - (view === 'whole' ? capo : first) + 1 },
    (_, index) => index + (view === 'whole' ? capo : first));
  const labels = view === 'neck' ? visibleFrets : [3, 5, 7, 9, 12, 15, scene.frets.length].filter(fret => fret >= capo);
  const [pickStart, pickEnd] = scene.pick;
  const path = (points: Point[]) => points.map(([px, py]) => `${px},${py}`).join(' ');
  const band = (start: number, end: number, extra: number): Point[] => [
    [start, stringY(scene, 1, count, start) - extra], [end, stringY(scene, 1, count, end) - extra],
    [end, stringY(scene, count, count, end) + extra], [start, stringY(scene, count, count, start) + extra],
  ];
  const pickOutline = band(pickStart, pickEnd, 20);
  const pickCorners = pickOutline.map(project);
  const pickX = pickCorners.map(point => point[0]);
  const pickY = pickCorners.map(point => point[1]);
  const left = Math.min(...pickX);
  const top = Math.min(...pickY);
  const pickWidth = Math.max(...pickX) - left;
  const pickHeight = Math.max(...pickY) - top;

  function swipe(event: PointerEvent<HTMLDivElement>, start: boolean) {
    if (start && event.button !== 0) return;
    const previous = drag.current.get(event.pointerId);
    if (!start && previous === undefined) return;
    const matrix = surface.current?.getScreenCTM();
    if (!matrix) return;
    const { x: hitX, y: hitY } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const string = nearestString(scene, count, [hitX, hitY]);
    if (start) event.currentTarget.setPointerCapture(event.pointerId);
    drag.current.set(event.pointerId, string);
    const crossed = sweptStrings(previous ?? null, string);
    if (crossed.length) onSweep(crossed);
  }

  const finish = (event: PointerEvent<HTMLDivElement>) => drag.current.delete(event.pointerId);
  const visible = (position: StringPosition) => visibleFrets.includes(position.fret);
  const marker = current && visible(current) && active.has(String(current.string)) ? current : null;
  const marks = showShape ? [...held.values()].filter(note => visible(note) && (!marker || positionKey(note) !== positionKey(marker))) : [];
  const fretScale = box[2] / (portrait ? view === 'whole' ? 170 : 260 : view === 'whole' ? 1060 : 520);

  return <div className="guitar-surface" data-view={view} data-portrait={portrait}
    style={{ '--scene-ratio': box[2] / box[3], '--scene-max': `${Math.round(470 * box[2] / box[3])}px` } as React.CSSProperties}>
    <svg viewBox={box.join(' ')} className="guitar-svg" aria-label={title} role="group">
      <g ref={surface} transform={transform}>
        <GuitarArt key={scene.id} scene={scene} siteRoot={siteRoot} view={view} />
        <g className="guitar-wires" data-photo-strings={Boolean(scene.legacy)} aria-hidden="true">
          {strings.map(string => {
            const start = scene.nut[0];
            const end = scene.saddle[0];
            const top = stringY(scene, string, count, start);
            const bottom = stringY(scene, string, count, end);
            const at = (pickStart + pickEnd) / 2;
            const sounding = active.has(String(string));
            return <g key={string} data-sounding={sounding} data-dampened={!held.has(string)}>
              <path className="guitar-wire-base" d={`M${start} ${top}L${end} ${bottom}`} strokeWidth={.66 + string * .12} vectorEffect="non-scaling-stroke" />
              {sounding && <path className="guitar-wire-live" d={`M${start} ${top}Q${at} ${stringY(scene, string, count, at) - 5} ${end} ${bottom}`} />}
            </g>;
          })}
          {capo > 0 && view !== 'strings' && <line className="guitar-capo" x1={scene.frets[capo - 1]} x2={scene.frets[capo - 1]}
            y1={stringY(scene, 1, count, scene.frets[capo - 1]) - 8} y2={stringY(scene, count, count, scene.frets[capo - 1]) + 8} />}
        </g>
        {view !== 'strings' && visibleFrets.flatMap(fret => strings.map(string => {
          const position = { string, fret };
          const key = positionKey(position);
          const pitch = pitches.get(key);
          if (!pitch) return null;
          const [start, end] = fretBounds(scene, fret);
          const edge = (at: number, side: number) => stringY(scene, string + side * .5, count, at)
            + (string === 1 && side < 0 || string === count && side > 0 ? side * 4 : 0);
          return <polygon className="guitar-fret-hit" key={key} data-scene-position={key}
            role="button" aria-label={`${stringName(string, locale)} · ${fretName(fret, capo, locale)} · ${formatPitch(pitch)}`}
            points={path([[start, edge(start, -1)], [end, edge(end, -1)], [end, edge(end, 1)], [start, edge(start, 1)]])}
            onClick={() => onFret(position, pitch)} />;
        }))}

        <g className="guitar-markers" aria-hidden="true">
          {marks.map(note => {
            const [px, py] = fretPoint(scene, note, count);
            return <circle key={note.string} className={note.fret === capo ? 'guitar-open-mark' : 'guitar-held-mark'} cx={px} cy={py} r={4.2 * fretScale} />;
          })}
          {marker && (() => {
            const [px, py] = fretPoint(scene, marker, count);
            return <circle className="guitar-active-mark" cx={px} cy={py} r={6.2 * fretScale} />;
          })()}
        </g>
      </g>
      {showShape && visibleFrets.includes(capo) && <g className="guitar-fret-labels" aria-hidden="true">
        {strings.filter(string => !held.has(string)).map(string => {
          const [px, py] = project(fretPoint(scene, { string, fret: capo }, count));
          return <text key={string} x={px} y={py} fontSize={13 * fretScale}>×</text>;
        })}
      </g>}
      {view !== 'strings' && <g className="guitar-fret-labels" aria-hidden="true">
        {labels.map(fret => {
          const [px, py] = fretPoint(scene, { fret, string: count }, count);
          const [labelX, labelY] = project([px, py + (view === 'whole' ? 26 : 12)]);
          return <text key={fret} x={labelX} y={labelY} fontSize={11 * fretScale}>{fret}</text>;
        })}
      </g>}
    </svg>
    {view !== 'neck' && <div className="guitar-pick-hit" data-pick-area aria-hidden="true"
      style={{
        left: `${(left - box[0]) / box[2] * 100}%`, top: `${(top - box[1]) / box[3] * 100}%`,
        width: `${pickWidth / box[2] * 100}%`, height: `${pickHeight / box[3] * 100}%`,
        clipPath: `polygon(${pickCorners.map(([px, py]) => `${(px - left) / pickWidth * 100}% ${(py - top) / pickHeight * 100}%`).join(',')})`,
      }}
      onPointerDown={event => swipe(event, true)} onPointerMove={event => swipe(event, false)}
      onPointerUp={event => { finish(event); onResume(); }} onPointerCancel={finish} onLostPointerCapture={finish} />}
  </div>;
}
