import type { Locale } from './locale.ts';
import { instrumentLabels, moreSections, navPages, siteCopy, type MoreSection, type NavGroup, type ToolPage } from './siteCopy.ts';
import { glossary } from './music/glossary.ts';
import { parseChordSymbol } from './music/chord-symbol.ts';

type Page = ToolPage | 'capo' | 'fretboard';
type Result = { route: string; label: string; detail: string; group: string };

const aliases: Record<Page, string> = {
  tuner: 'tuning tune pitch microphone 调弦 定音 六弦校音',
  metronome: 'BPM click beat tempo tap tempo 速度 打拍 节拍 拍号 打点',
  capo: 'capodastro capo position transposing capo 移调夹 夹几品 转调',
  fretboard: 'fingerboard guitar electric acoustic ukulele bass drop d open strings 木吉他 电吉他 贝斯 尤克里里 查音 同音 零品',
  chords: 'chord shapes chord chart voicing chord finder dominant seventh dom7 dominant7 dominant 7 属七 属七和弦 大横按 开放和弦',
  scales: 'pentatonic blues caged modes scale finder scale shape 布鲁斯 五声音阶 CAGED 调式 把位',
  'circle-of-fifths': 'fifth circle key signatures relative minor 五度环 调号 调关系 关系大小调',
  'note-reference': 'piano keyboard midi virtual instrument solfege piano notes 音名 唱名 固定调 首调 键盘 钢琴 虚拟乐器',
  'interval-finder': 'interval calculator semitone enharmonic 纯五度 三全音 大小音程 等音 半音',
  'chord-progression': 'nashville roman numerals transpose slash chord chord sequence 和弦转调 和弦移调 罗马数字 级数 和弦走向',
  glossary: 'dictionary terms symbols abbreviations 吉他术语 记号 缩写',
  sequence: 'melodic sequence 132 243 354 three note pattern 三音 音阶模进 模进练习',
  'chord-practice': 'chord changes chord transitions switch chords 和弦转换 换和弦 属七跟练',
  'strum-practice': 'strum pattern dead note rhythm guitar 扫弦 节奏型 闷弦 空击 上扫 下扫',
  'arpeggio-practice': 'triad inversion arpeggios triads 三和弦 分解和弦 琶音',
  'fretboard-memory': 'memorize fretboard fret quiz fretboard notes 背指板 指板背音 认品',
  'jam-track': 'jam improvisation backing track jamtrack 伴奏 跟伴奏 即兴 鼓机伴奏',
  'technique-practice': 'palm mute upstroke legato alternate picking hammer on pull off slide bend vibrato harmonic 交替拨弦 闷音 击勾弦 滑音 推弦 泛音 揉弦',
  'practice-routine': 'practice timer warmup practice planner 热身 定时 练琴计时 练琴顺序',
  'playing-feedback': 'sing back pitch feedback play back timing 跟弹 唱回来 跟唱 拾音校对',
  'sight-reading': 'sight reading read sheet staff notes 识谱 看谱 读谱 五线谱',
  'rhythm-drill': 'rhythm exercise timing syncopation tap rhythm dotted note 节奏听写 切分 附点 补拍',
  'interval-drill': 'interval test interval training ear training 音程听辨 听音 练耳',
  'chord-drill': 'chord quiz chord ear training dominant seventh dom7 dominant7 dominant 7 属七 属七和弦 和弦听辨 转位测试',
  'scale-drill': 'scale quiz scale ear training 听音阶 音阶听辨 五声音阶',
  'key-signature-drill': 'key signature quiz treble bass alto tenor 调号检测 升降记号 谱号',
  'melody-dictation': 'melody dictation ear training melodic transcription 旋律听辨 扒旋律 听记',
  'mixed-quiz': 'ear training random quiz theory test 综合测试 乐理测验 练耳',
  'score-player': 'guitar pro gp gp3 gp4 gp5 gpx musicxml mxl playback 曲谱试听 播放吉他谱 五线谱播放',
  'chord-sheet': 'chordpro print lyrics chord chart transpose song 歌词谱 歌词和弦 弹唱谱 打印谱',
  'tab-editor': 'guitar tab tablature ascii tab write tab 六线谱 吉他谱 制谱 写谱 文本谱',
  arrangement: 'midi wav drums accompaniment arranger 节奏编排 鼓点 伴奏分轨 伴奏导出',
  'slow-loop': 'slow down looper A/B repeat tempo mp3 pitch shift audio loop 降速 减速 变速 循环播放 变调 音频循环',
  instruments: 'virtual guitar virtual instruments steel string classical guitar nylon electric guitar bass strumming 虚拟乐器 虚拟吉他 钢弦 古典吉他 尼龙弦 扫弦 拨弦',
  offline: 'offline PWA download cache install 断网 无网 缓存 离线包 安装',
  recording: 'record mic wav input compare audio microphone 录音器 录琴 录一遍 对齐音频 两段对照 麦克风录音',
};

const languages = ['en', 'zh-CN'] as const;
const entries = (Object.entries(navPages) as [NavGroup, readonly Page[]][])
  .flatMap(([group, pages]) => pages.map(page => ({ group, page })));

function words(value: string) {
  return value.normalize('NFKC').toLowerCase().replaceAll('♭', 'b').replaceAll('♯', '#')
    .replace(/[^\p{L}\p{N}#+/]+/gu, ' ').trim();
}

function label(page: Page, locale: Locale) {
  const copy = siteCopy[locale];
  return page === 'fretboard' ? copy.fretboardTitle : page === 'capo' ? copy.capo.name : copy.tools[page].name;
}

function detail(page: Page, locale: Locale) {
  return page === 'fretboard' ? (locale === 'en' ? 'Hear notes and find them across instruments and tunings.' : '试听不同乐器，查各调弦下的音名和同音位置。')
    : page === 'capo' ? siteCopy[locale].capo.hint : siteCopy[locale].tools[page].description;
}

const sections = new Map((Object.entries(moreSections) as [MoreSection, readonly ToolPage[]][])
  .flatMap(([section, pages]) => pages.map(page => [page, section] as const)));

const instrumentMatches = Object.entries(instrumentLabels.en).flatMap(([id, name]) => {
  const key = id as keyof typeof instrumentLabels.en;
  const chinese = instrumentLabels['zh-CN'][key];
  const exact = id === 'classical' ? [name, chinese, 'nylon guitar', 'nylon-string guitar', '尼龙弦吉他']
    : id === 'acoustic' ? ['virtual acoustic guitar', '虚拟木吉他'] : [];
  return [...exact, `virtual ${name}`, `虚拟${chinese}`].map(alias => ({ key, alias: words(alias) }));
});

const indexed = entries.map(({group, page}) => ({
  group, page, section: page === 'capo' || page === 'fretboard' ? undefined : sections.get(page),
  names: [...languages.map(locale => words(label(page, locale))), words(page)],
  hints: words(aliases[page]),
  descriptions: languages.map(locale => words(detail(page, locale))),
}));

const dominant = glossary.find(term => term.id === 'dominant-seven')!;
const dominantNames = new Set([...dominant.name, ...dominant.aliases, 'dominant7'].map(words));
const terms = glossary.map(term => ({ term, names: [...term.name, ...term.aliases].map(words).filter(name => name.length > 1) }));

function match(text: string, query: string, tokens: string[]) {
  return text.includes(query) || (tokens.length > 1 && tokens.every(token => text.includes(token)));
}

export function searchTools(value: string, locale: Locale): Result[] {
  const query = words(value.slice(0, 120));
  if (!query) return [];
  const tokens = query.split(' ');
  const instrument = instrumentMatches.find(match => match.alias === query)?.key;
  const input = value.slice(0, 120).normalize('NFKC').trim();
  const chord = dominantNames.has(query) ? parseChordSymbol('G7') : parseChordSymbol(input);
  const results: { score: number; item: Result }[] = [];
  for (const entry of indexed) {
    const { page, group, section, names, hints, descriptions } = entry;
    let score = names.includes(query) ? 100
      : names.some(name => name.startsWith(query)) ? 82
      : names.some(name => match(name, query, tokens)) ? 65
      : match(hints, query, tokens) ? 51
      : descriptions.some(description => match(description, query, tokens)) ? 30 : 0;
    let route = `${page}/`;
    let name = label(page, locale);
    if (chord && (page === 'chords' || page === 'chord-practice') && (!dominantNames.has(query) || page === 'chords')) {
      route += `?${new URLSearchParams({ chord: chord.name })}`;
      name += ` · ${chord.name}`;
      score = page === 'chords' ? 125 : 95;
    }
    if (page === 'instruments' && instrument) {
      route += `?instrument=${instrument}`;
      name += ` · ${instrumentLabels[locale][instrument]}`;
      score = 115;
    }
    if (dominantNames.has(query) && page === 'chord-drill') score = 90;
    if (score) results.push({ score, item: { route, label: name, detail: detail(page, locale), group: section ? siteCopy[locale].nav.moreSections[section] : siteCopy[locale].nav.groups[group].name } });
  }
  const lang = locale === 'en' ? 0 : 1;
  for (const { term, names } of terms) {
    if (!names.some(name => name === query || (query.length >= 2 && name.startsWith(query)))) continue;
    results.push({
      score: names.includes(query) ? 74 : 47,
      item: { route: `glossary/?${new URLSearchParams({ q: term.name[lang] })}`,
        label: term.name[lang], detail: term.action[lang], group: siteCopy[locale].tools.glossary.name },
    });
  }
  return results.sort((a, b) => b.score - a.score).map(({ item }) => item);
}
