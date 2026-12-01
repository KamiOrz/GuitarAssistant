import { type Key } from './capo.ts';
import { transposeProgression } from './chord-progression.ts';
import { parseChordSymbol } from './chord-symbol.ts';
import { noteName, parsePitch } from './pitch.ts';

type SheetSection = 'verse' | 'chorus' | 'bridge' | 'tab' | 'grid';
type SheetKind = 'title' | 'subtitle' | 'comment' | 'key' | 'section' | 'end' | 'lyrics' | 'literal' | 'blank' | 'hidden';
type SheetRecord = { raw: string; newline: string; kind: SheetKind; section?: SheetSection; value?: string };
export type SheetRun = { text: string; chord?: string; annotation?: string };

const direct = /^([\t ]*\{\s*)([a-z_][a-z_0-9-]*)(?:([\t ]*:[\t ]*|[\t ]+)(.*?))?([\t ]*\}[\t ]*)$/iu;
const brackets = /(?<!\\)\[([^\[\]\r\n]+)\]/gu;
const fields: Record<string, SheetKind> = {
  title: 'title', t: 'title', subtitle: 'subtitle', st: 'subtitle', comment: 'comment', c: 'comment',
  comment_italic: 'comment', ci: 'comment', comment_box: 'comment', cb: 'comment', highlight: 'comment', key: 'key',
};
const starts: Record<string, SheetSection> = {
  start_of_verse: 'verse', sov: 'verse', start_of_chorus: 'chorus', soc: 'chorus', start_of_bridge: 'bridge', sob: 'bridge',
  start_of_tab: 'tab', sot: 'tab', start_of_grid: 'grid', sog: 'grid',
};
const ends: Record<string, SheetSection> = {
  end_of_verse: 'verse', eov: 'verse', end_of_chorus: 'chorus', eoc: 'chorus', end_of_bridge: 'bridge', eob: 'bridge',
  end_of_tab: 'tab', eot: 'tab', end_of_grid: 'grid', eog: 'grid',
};

export function parseSheetKey(key: string): Key | undefined {
  const match = /^([A-Ga-g](?:[#♯b♭]{1,2})?)\s*(m(?:inor)?|maj(?:or)?)?$/iu.exec(key.trim());
  const tonic = match && parsePitch(match[1] + '4');
  if (!match || !tonic) return;
  const mode = /^(m|minor|min)$/iu.test(match[2] ?? '') ? 'minor' : 'major';
  return { tonic: noteName(tonic), mode };
}

export function readChordSheet(source: string): SheetRecord[] {
  const segments = source.split(/(\r\n|\n|\r)/u);
  const openSections: SheetSection[] = [];
  const lines: SheetRecord[] = [];
  for (let i = 0; i < segments.length; i += 2) {
    const raw = segments[i];
    const newline = segments[i + 1] ?? '';
    const section = openSections.at(-1);
    const match = direct.exec(raw);
    const tag = match?.[2].toLowerCase() ?? '';
    const value = match?.[4]?.trim();
    if (section === 'tab' || section === 'grid') {
      if (ends[tag] === section) {
        openSections.pop();
        lines.push({ raw, newline, kind: 'end', section });
      } else lines.push({ raw, newline, kind: 'literal', section });
    } else if (starts[tag]) {
      openSections.push(starts[tag]);
      lines.push({ raw, newline, kind: 'section', section: starts[tag], value });
    } else if (ends[tag]) {
      const start = openSections.lastIndexOf(ends[tag]);
      if (start >= 0) openSections.splice(start);
      lines.push({ raw, newline, kind: 'end', section: ends[tag] });
    } else if (match) {
      lines.push({ raw, newline, kind: tag === 'chorus' ? 'comment' : fields[tag] ?? 'hidden', section, value });
    } else if (!raw.trim()) lines.push({ raw, newline, kind: 'blank', section });
    else if (/^\s*#/u.test(raw)) lines.push({ raw, newline, kind: 'hidden', section });
    else lines.push({ raw, newline, kind: 'lyrics', section });
  }
  return lines;
}

export function chordSheetKey(source: string) {
  return readChordSheet(source).flatMap((line) => line.kind === 'key' && line.value ? [parseSheetKey(line.value)] : []).find(Boolean);
}

export function chordSheetRuns(line: string) {
  const runs: SheetRun[] = [];
  let before = 0;
  let pending: Pick<SheetRun, 'chord' | 'annotation'> = {};
  for (const match of line.matchAll(brackets)) {
    const token = match[1];
    if (!token.startsWith('*') && !parseChordSymbol(token) && !/^N\.?C\.?$/iu.test(token)) continue;
    const text = line.slice(before, match.index);
    if (text || pending.chord || pending.annotation) runs.push({ ...pending, text });
    pending = token.startsWith('*') ? { annotation: token.slice(1) } : { chord: token };
    before = match.index + match[0].length;
  }
  if (before < line.length || pending.chord || pending.annotation) runs.push({ ...pending, text: line.slice(before) });
  return runs;
}

function transposeChord(chordText: string, source: Key, target: Key) {
  const chord = parseChordSymbol(chordText);
  return chord ? transposeProgression([{ text: chordText, kind: 'chord', chord }], source, target)[0].text : chordText;
}

export function transposeChordSheet(text: string, source: Key, target: Key) {
  if (source.tonic === target.tonic) return text;
  return readChordSheet(text).map(({ raw, newline, kind }) => {
    if (kind === 'lyrics') return raw.replace(brackets, (original, symbol: string) => {
      const converted = transposeChord(symbol, source, target);
      return converted === symbol ? original : `[${converted}]`;
    }) + newline;
    if (kind === 'key') return raw.replace(direct, (original, opening: string, tag: string, separator: string, key: string, closing: string) => {
      const current = key && parseSheetKey(key);
      if (!current) return original;
      const suffix = current.mode === 'minor' ? 'm' : '';
      return opening + tag + separator + transposeChord(current.tonic + suffix, source, target) + closing;
    }) + newline;
    return raw + newline;
  }).join('');
}

export const originalChordSheet = `{title: Lantern Steps}
{subtitle: Guitar Assistant · Original}
{key: C}

{start_of_verse: Verse}
[C]Under the lantern, [G/B]follow the line
[Am]Footsteps in amber, [F]keeping in time
{end_of_verse}

{start_of_chorus: Chorus}
[C/E]Sing through the night, [F]let the strings ring
[Dm7]Hold to the rhythm, [G7]then back [C]home
{end_of_chorus}

{comment: Repeat chorus}
`;
