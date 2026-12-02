import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { alphaTab } from '@coderline/alphatab-vite';
import { defineConfig } from 'vite';

const pages = [
  'index.html',
  'tuner/index.html',
  'metronome/index.html',
  'chords/index.html',
  'scales/index.html',
  'sequence/index.html',
  'circle-of-fifths/index.html',
  'chord-practice/index.html',
  'strum-practice/index.html',
  'arpeggio-practice/index.html',
  'fretboard-memory/index.html',
  'jam-track/index.html',
  'technique-practice/index.html',
  'practice-routine/index.html',
  'note-reference/index.html',
  'interval-finder/index.html',
  'chord-progression/index.html',
  'glossary/index.html',
  'sight-reading/index.html',
  'rhythm-drill/index.html',
  'interval-drill/index.html',
  'chord-drill/index.html',
  'scale-drill/index.html',
  'key-signature-drill/index.html',
  'melody-dictation/index.html',
  'mixed-quiz/index.html',
  'playing-feedback/index.html',
  'score-player/index.html',
  'chord-sheet/index.html',
  'tab-editor/index.html',
  'arrangement/index.html',
  'slow-loop/index.html',
  'recording/index.html',
  'offline/index.html',
  'instruments/index.html',
  'fretboard/index.html',
  'capo/index.html',
];

export default defineConfig({
  base: './',
  plugins: [react(), alphaTab({ assetOutputDir: fileURLToPath(new URL('public/score-engine/', import.meta.url)) })],
  build: {
    rolldownOptions: {
      input: pages.map((page) => fileURLToPath(new URL(page, import.meta.url))),
    },
  },
});
