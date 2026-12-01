import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { BeatGrid, Region } from './music/audio-timeline';
import { clockText } from './music/audio-timeline';

type WaveformProps = {
  peaks?: Float32Array;
  duration: number;
  sourceStart?: number;
  sourceDuration?: number;
  region?: Region;
  position: number;
  grid?: BeatGrid;
  name: string;
  edgeNames?: [string, string];
  onSeek: (time: number) => void;
  onBoundary?: (edge: keyof Region, time: number) => void;
};

export function AudioWaveform({ peaks, duration, sourceStart = 0, sourceDuration = duration, region, position, grid, name, edgeNames, onSeek, onBoundary }: WaveformProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const percentage = (seconds: number) => `${100 * seconds / Math.max(duration, 0.001)}%`;
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!canvas.current || width < 1) return;
    const ratio = window.devicePixelRatio || 1;
    const height = canvas.current.clientHeight;
    canvas.current.width = Math.round(width * ratio);
    canvas.current.height = Math.round(height * ratio);
    const ctx = canvas.current.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);
    const style = getComputedStyle(canvas.current);
    const waveColor = style.getPropertyValue('--wave-ink').trim();
    const gridColor = style.getPropertyValue('--wave-grid').trim();
    ctx.strokeStyle = gridColor;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    if (grid && duration > 0) {
      const interval = 60 / grid.bpm;
      const stride = interval * Math.max(1, Math.ceil(10 * duration / (width * interval)));
      const first = grid.offset + Math.ceil(-grid.offset / stride) * stride;
      for (let time = first; time < duration; time += stride) {
        const x = Math.round(time / duration * width) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
    }
    ctx.stroke();
    if (!peaks) return;
    ctx.fillStyle = waveColor;
    const columns = Math.max(1, Math.floor(width / 3));
    const maximum = Math.max(0.12, ...peaks);
    for (let i = 0; i < columns; i++) {
      const position = (i / columns * duration - sourceStart) / sourceDuration;
      if (position < 0 || position >= 1) continue;
      const value = peaks[Math.floor(position * peaks.length)] / maximum;
      const half = Math.max(0.5, value * (height / 2 - 16));
      ctx.fillRect(i * width / columns, height / 2 - half, 2, half * 2);
    }
  }, [peaks, width, duration, sourceStart, sourceDuration, grid]);

  function pointerTime(event: PointerEvent): number {
    const bounds = container.current?.getBoundingClientRect();
    if (!bounds) return 0;
    return duration * Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
  }

  return <div className="audio-wave-wrap">
    <div className="audio-wave" ref={container}>
      <canvas ref={canvas} aria-hidden="true" />
      {region && <div className="audio-wave-region" style={{ left: percentage(region.a), right: percentage(duration - region.b) }} />}
      <div className="audio-wave-cursor" style={{ left: percentage(position) }} />
      <input className="audio-wave-seek" type="range" min={0} max={duration || 1} step={0.01}
        value={position} aria-label={name} aria-valuetext={clockText(position)} disabled={!duration}
        onChange={event => onSeek(Number(event.target.value))}
        onPointerDown={event => {
          if (!duration) return;
          event.preventDefault();
          event.currentTarget.focus();
          event.currentTarget.setPointerCapture(event.pointerId);
          onSeek(pointerTime(event));
        }}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) onSeek(pointerTime(event));
        }} />
      {region && onBoundary && (['a', 'b'] as const).map((edge, i) => <button key={edge} className="audio-wave-handle"
        style={{ '--edge': percentage(region[edge]) } as CSSProperties}
        aria-label={edgeNames?.[i]} title={`${edgeNames?.[i]} · ${clockText(region[edge])}`}
        onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) onBoundary(edge, pointerTime(event));
        }}
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const step = event.shiftKey ? 1 : grid ? 60 / grid.bpm : 0.05;
          onBoundary(edge, region[edge] + (event.key === 'ArrowLeft' ? -step : step));
        }}>{edge.toUpperCase()}</button>)}
    </div>
    <div className="audio-wave-ruler" aria-hidden="true">
      {[0, .25, .5, .75, 1].map(fraction => <span key={fraction}>{clockText(duration * fraction)}</span>)}
    </div>
  </div>;
}
