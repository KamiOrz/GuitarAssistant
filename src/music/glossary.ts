import type { Technique } from './technique-practice.ts';

export type TermCategory = 'technique' | 'notation' | 'theory';
type Pair = readonly [english: string, chinese: string];
type GlossaryTerm = {
  id: string;
  category: TermCategory;
  name: Pair;
  symbol: string;
  aliases: string[];
  action: Pair;
  example: string;
  technique?: Technique;
  tool?: string;
};

export const glossary: readonly GlossaryTerm[] = [
  { id: 'palm-mute', category: 'technique', name: ['Palm mute', '手掌制音'], symbol: 'P.M.',
    aliases: ['闷音', '掌根闷音', '右手制音', 'PM', '×'],
    action: ['Rest the edge of your picking hand lightly on the strings near the bridge. The notes still have a pitch, with a shorter decay.', '用拨弦手靠小指侧的掌缘轻搭琴桥附近的琴弦。音高仍可辨认，延音会缩短。'],
    example: 'P.M. ────', technique: 'damping' },
  { id: 'dead-note', category: 'notation', name: ['Dead note', '闷弦'], symbol: '×',
    aliases: ['x', 'ghost note', '哑音', '阻尼音', '空击'],
    action: ['Touch the string without pressing it to the fret. Strike for a percussive sound with no clear sustained pitch.', '轻触琴弦但不按实，拨弦或扫弦时听到短促的打击声。'],
    example: 'x–x–x', tool: 'strum-practice/' },
  { id: 'hammer', category: 'technique', name: ['Hammer-on', '击弦'], symbol: 'h',
    aliases: ['hammer on', '击勾弦', 'H.O.'],
    action: ['Pick the first note, then land a fret-hand finger firmly on the higher fret of the same string.', '拨响起音后，用左手手指快速落在同一根弦的高品位。'],
    example: '5h7', technique: 'legato' },
  { id: 'pull', category: 'technique', name: ['Pull-off', '勾弦'], symbol: 'p',
    aliases: ['pull off', '拉弦', 'P.O.'],
    action: ['Hold the lower note, then pull the higher fretting finger slightly across the string as it leaves.', '预先按住低把位音，离开高品的手指轻勾琴弦，让低音响起。'],
    example: '7p5', technique: 'legato' },
  { id: 'slide', category: 'technique', name: ['Slide', '滑音'], symbol: '/',
    aliases: ['\\', 'glissando', 'gliss.', '上滑', '下滑'],
    action: ['Keep pressure on the string as you move the fretting finger to the destination fret.', '保持按弦压力，把同一根弦上的手指滑到目标品。'],
    example: '5/7', technique: 'slide' },
  { id: 'bend', category: 'technique', name: ['Bend', '推弦'], symbol: 'b',
    aliases: ['full bend', 'half bend', 'release bend', '弯音'],
    action: ['Push the string sideways to raise its pitch. Check the target by playing it directly; a full bend rises two semitones.', '向侧面推弦抬高音高。先直接按出目标音作为参照，全音推弦上升两个半音。'],
    example: '8b10', technique: 'bend' },
  { id: 'vibrato', category: 'technique', name: ['Vibrato', '揉弦'], symbol: '~',
    aliases: ['颤音', 'vib.'],
    action: ['Repeat small, steady pitch movements while holding the note. Keep the center pitch audible.', '按住音后做幅度小而均匀的音高摆动，保持中心音清晰。'],
    example: '7~', technique: 'vibrato' },
  { id: 'harmonic', category: 'technique', name: ['Natural harmonic', '自然泛音'], symbol: '◇',
    aliases: ['harmonics', '泛音', 'N.H.', '<12>'],
    action: ['Touch the string directly above the fret wire and pick it. Lift the touching finger as the harmonic rings.', '手指轻碰品丝正上方的琴弦，拨响后抬起轻触的手指。'],
    example: '<12>', technique: 'harmonics' },
  { id: 'alternate', category: 'technique', name: ['Alternate picking', '交替拨弦'], symbol: '↓↑',
    aliases: ['upstroke', 'downstroke', 'alternate', '上下拨', '交替拨弦'],
    action: ['Alternate downstrokes and upstrokes. Keep that order when the phrase changes strings.', '下拨、上拨交替进行，换弦时保持拨弦顺序。'],
    example: '↓ ↑ ↓ ↑', technique: 'alternate' },
  { id: 'barre', category: 'technique', name: ['Barre', '横按'], symbol: '▰',
    aliases: ['bar chord', 'barré', '封闭和弦', '大横按', '小横按'],
    action: ['Use one finger to hold multiple strings at the same fret. Check the notes one string at a time.', '用一根手指按住同品的数根弦，再逐弦确认能清楚发声。'],
    example: 'C I', technique: 'barre' },
  { id: 'open-string', category: 'notation', name: ['Open string', '空弦'], symbol: '0',
    aliases: ['open note', '零品', '琴枕'],
    action: ['Pick the indicated string without fretting it. The horizontal line tells you which string to play.', '按六线谱指定的那根弦直接拨响，无需按品。'],
    example: 'e|–0–', tool: 'fretboard/' },
  { id: 'tab', category: 'notation', name: ['Tablature', '六线谱'], symbol: 'TAB',
    aliases: ['吉他谱', 'tab', '弦品'],
    action: ['Read the top line as string 1. Each number gives the fret on that string; vertically aligned notes sound together.', '最上方是第一弦，数字是对应弦的品号。上下对齐的数字同时弹。'],
    example: 'e|–0–\nB|–1–', tool: 'technique-practice/' },
  { id: 'flat', category: 'notation', name: ['Flat', '降号'], symbol: '♭',
    aliases: ['降半音', 'bemol', 'b'],
    action: ['Lower the written note by one semitone. On the same guitar string, that is one fret toward the nut.', '将所写音名降低一个半音，在同一根弦上相当于往琴枕方向退一品。'],
    example: 'B → B♭', tool: 'note-reference/' },
  { id: 'sharp', category: 'notation', name: ['Sharp', '升号'], symbol: '♯',
    aliases: ['#', '升半音', 'diesis'],
    action: ['Raise the written note by one semitone. On the same string, move one fret toward the bridge.', '将所写音名提高一个半音，在同一根弦上往琴桥方向前进一品。'],
    example: 'F → F♯', tool: 'note-reference/' },
  { id: 'natural', category: 'notation', name: ['Natural sign', '还原号'], symbol: '♮',
    aliases: ['natural accidental', '还原记号', '本位号'],
    action: ['Use the natural pitch of the named note, cancelling the applicable sharp or flat.', '弹所写字母对应的自然音，取消原先适用的升降。'],
    example: 'F♯ → F♮', tool: 'note-reference/' },
  { id: 'capo', category: 'notation', name: ['Capo', '变调夹'], symbol: 'CAPO',
    aliases: ['capo position', '夹位'],
    action: ['Clamp behind the indicated fret. The original finger shapes sound higher by one semitone per fret.', '把夹子装在指定品的品丝后方，原按法每升一个夹位便高一个半音。'],
    example: 'CAPO 2', tool: 'capo/' },
  { id: 'slash-chord', category: 'theory', name: ['Slash chord', '斜线和弦'], symbol: 'C/E',
    aliases: ['slash bass', '低音', '转位和弦'],
    action: ['Play the chord before the slash. Keep the note after the slash as the lowest sounding note.', '斜线前是和弦，斜线后是最低的实响音。'],
    example: 'C/E', tool: 'chords/?chord=C%2FE' },
  { id: 'dominant-seven', category: 'theory', name: ['Dominant seventh', '属七和弦'], symbol: '7',
    aliases: ['属七', 'dom7', 'dominant 7', 'V7'],
    action: ['Play a major triad with a minor seventh above its root. Hear G7 resolve to C.', '大三和弦加根音上方小七度。比较 G7 到 C 时的解决感。'],
    example: 'G7 → C', tool: 'chords/?chord=G7' },
  { id: 'tritone', category: 'theory', name: ['Tritone', '三全音'], symbol: 'A4 / d5',
    aliases: ['augmented fourth', 'diminished fifth', '增四度', '减五度'],
    action: ['Count six semitones. Count letter names as well to distinguish an augmented fourth from a diminished fifth.', '先数出六个半音，再数音名字母，区分增四度和减五度。'],
    example: 'C–F♯ / C–G♭', tool: 'interval-finder/' },
];

function simplify(value: string) {
  return value.normalize('NFKC').toLowerCase().replaceAll('♭', 'b').replaceAll('♯', '#').replace(/[.\s-]+/gu, '');
}

export function findGlossaryTerms(query: string, category?: TermCategory) {
  const match = simplify(query);
  return glossary.map((term) => {
    if (category && term.category !== category) return { term, rank: 0 };
    const symbolMatch = term.symbol.toLowerCase() === query.trim().toLowerCase();
    const values = [term.symbol, ...term.name, ...term.aliases].map(simplify);
    const exact = values.includes(match);
    const matchLength = [...match].length;
    const contains = matchLength > 1 && values.some((value) => value.includes(match));
    return { term, rank: match === '' ? 1 : symbolMatch ? 3 : exact ? 2 : contains ? 1 : 0 };
  }).filter(({ rank }) => rank > 0).sort((a, b) => b.rank - a.rank).map(({ term }) => term);
}
