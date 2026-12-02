import type { Locale } from './locale';

export const instrumentLabels = {
  en: { acoustic: 'Acoustic guitar', electric: 'Electric guitar', ukulele: 'Ukulele', bass: 'Bass', violin: 'Violin', glockenspiel: 'Glockenspiel', xylophone: 'Xylophone' },
  'zh-CN': { acoustic: '木吉他', electric: '电吉他', ukulele: '尤克里里', bass: '贝斯', violin: '小提琴', glockenspiel: '钟琴', xylophone: '木琴' },
} as const;

export const toolPages = ['tuner', 'metronome', 'chords', 'scales', 'sequence', 'circle-of-fifths', 'chord-practice', 'strum-practice', 'arpeggio-practice', 'fretboard-memory', 'jam-track', 'technique-practice', 'practice-routine', 'note-reference', 'interval-finder', 'chord-progression', 'glossary', 'sight-reading', 'rhythm-drill', 'interval-drill', 'chord-drill', 'scale-drill', 'key-signature-drill', 'melody-dictation', 'mixed-quiz', 'playing-feedback', 'score-player', 'chord-sheet', 'tab-editor', 'arrangement', 'slow-loop', 'recording', 'offline', 'instruments'] as const;

export type ToolPage = (typeof toolPages)[number];
export const moreSections = {
  drills: ['sight-reading', 'rhythm-drill', 'interval-drill', 'chord-drill', 'scale-drill', 'key-signature-drill', 'melody-dictation', 'mixed-quiz'],
  scores: ['score-player', 'chord-sheet', 'tab-editor', 'arrangement'],
  audio: ['instruments', 'slow-loop', 'recording'],
  site: ['offline'],
} as const;
export type MoreSection = keyof typeof moreSections;
export const navPages = {
  tools: ['tuner', 'metronome', 'capo'],
  fretboard: ['fretboard', 'chords', 'scales'],
  theory: ['circle-of-fifths', 'note-reference', 'interval-finder', 'chord-progression', 'glossary'],
  practice: ['sequence', 'chord-practice', 'strum-practice', 'arpeggio-practice', 'fretboard-memory', 'jam-track', 'technique-practice', 'practice-routine', 'playing-feedback'],
  more: [...moreSections.drills, ...moreSections.scores, ...moreSections.audio, ...moreSections.site],
} as const;
export type NavGroup = keyof typeof navPages;

type NavSection = { name?: string; items: readonly string[] };

export interface SiteCopy {
  brand: string;
  skipLink: string;
  fretboardTitle: string;
  capo: { name: string; hint: string; previewLabel: string };
  nav: {
    home: string;
    main: string;
    open: string;
    close: string;
    language: string;
    inDevelopment: string;
    moreSections: Record<MoreSection, string>;
    groups: Record<NavGroup, { name: string; upcoming?: readonly NavSection[] }>;
  };
  home: {
    title: string;
    quickTools: string;
    context: string;
    noteGroups: string;
    fretboardAlt: string;
    openPractice: string;
  };
  tools: Record<ToolPage, { name: string; hint: string; description: string; previewLabel: string }>;
  accessibility: {
    heading: string;
    sound: string;
    motion: string;
    previewSound: string;
    audioError: string;
  };
}

export const siteCopy: Record<Locale, SiteCopy> = {
  en: {
    brand: 'Guitar Assistant',
    skipLink: 'Skip to content',
    fretboardTitle: 'Interactive fretboard',
    capo: { name: 'Capo calculator', hint: 'Find the fret for your key', previewLabel: 'Capo calculator' },
    nav: {
      home: 'Guitar Assistant home',
      main: 'Main navigation',
      open: 'Open navigation',
      close: 'Close navigation',
      language: 'Interface language',
      inDevelopment: 'In development',
      moreSections: { drills: 'Drills', scores: 'Scores', audio: 'Audio tools', site: 'Site' },
      groups: {
        tools: { name: 'Tools' },
        fretboard: { name: 'Fretboard' },
        theory: { name: 'Theory', upcoming: [] },
        practice: { name: 'Practice' },
        more: { name: 'More' },
      },
    },
    home: {
      title: 'Guitar tools',
      quickTools: 'Quick tools',
      context: 'C major · Standard tuning',
      noteGroups: 'Example note groups',
      fretboardAlt: 'Example of C3 on the fifth string at fret three',
      openPractice: 'Start practice',
    },
    tools: {
      tuner: {
        name: 'Tuner',
        hint: 'Check each string',
        description: 'Tune a standard six-string guitar with pitch feedback and reference tones.',
        previewLabel: 'Tuner',
      },
      metronome: {
        name: 'Metronome',
        hint: 'Set your tempo',
        description: 'Set a tempo and time signature, then follow audible and visual beats.',
        previewLabel: 'Metronome',
      },
      chords: {
        name: 'Chord library',
        hint: 'Find a fingering',
        description: 'Find, filter, and hear playable guitar voicings.',
        previewLabel: 'Chord library',
      },
      scales: { name: 'Scale patterns', hint: 'Link positions', description: 'Explore scales and find shared fretboard positions.', previewLabel: 'Scale patterns' },
      'chord-practice': { name: 'Chord practice', hint: 'Practice changes', description: 'Preview chord shapes before each change.', previewLabel: 'Chord practice' },
      'strum-practice': { name: 'Strumming practice', hint: 'Build a rhythm', description: 'Practice strums, muted strokes and accents.', previewLabel: 'Strumming practice' },
      'arpeggio-practice': { name: 'Scale and arpeggio practice', hint: 'Practice inversions', description: 'Practice three-string triads and scales with synchronized TAB.', previewLabel: 'Scale and arpeggio practice' },
      'fretboard-memory': { name: 'Fretboard recall', hint: 'Learn fretboard notes', description: 'Practice mapping sounding pitches and TAB to real fret positions.', previewLabel: 'Fretboard recall' },
      'jam-track': { name: 'Backing tracks', hint: 'Practice improvisation', description: 'Play along with guitar, bass and editable drums.', previewLabel: 'Backing tracks' },
      'technique-practice': { name: 'Technique drills', hint: 'Practice guitar techniques', description: 'Practice original phrases with looping, fingering, and synchronized TAB.', previewLabel: 'Technique drills' },
      'practice-routine': { name: 'Practice routine', hint: 'Plan your practice', description: 'Arrange timed and round-based practice steps.', previewLabel: 'Practice routine' },
      arrangement: { name: 'Backing-track arranger', hint: 'Build sections, drums and mixes', description: 'Arrange chords and drum steps, mix tracks, and export MIDI or WAV.', previewLabel: 'Backing-track arranger' },
      'slow-loop': { name: 'Slowdown and looping', hint: 'Isolate a phrase and change speed', description: 'Open local audio, set an A/B loop, and adjust speed or pitch independently.', previewLabel: 'Slowdown and looping' },
      recording: { name: 'Recording comparison', hint: 'Align a reference and your take', description: 'Record or open two local clips, align their starts, and switch between them.', previewLabel: 'Recording comparison' },
      instruments: { name: 'Virtual instruments', hint: 'Play chords and solos', description: 'Fret and sweep on the guitar, bass and ukulele. Play violin and chromatic percussion with recorded sounds.', previewLabel: 'Virtual instruments' },
      offline: { name: 'Offline tools', hint: 'Download the static app', description: 'Prepare the site and its built-in audio for use without an internet connection.', previewLabel: 'Offline tools' },
      'tab-editor': { name: 'Tab editor', hint: 'Write and play six-string TAB', description: 'Edit frets, durations, rests and articulations, or import text TAB.', previewLabel: 'Tab editor' },
      'chord-sheet': { name: 'Chord sheets', hint: 'Edit, transpose and print ChordPro', description: 'Keep lyrics and sections while transposing chords for singing and playing.', previewLabel: 'Chord sheets' },
      'score-player': { name: 'Score player', hint: 'Play, solo and loop a local score', description: 'Open MusicXML or Guitar Pro and practice a passage with synchronized notation.', previewLabel: 'Score player' },
      'playing-feedback': { name: 'Playing feedback', hint: 'Compare an acoustic phrase with your playing', description: 'Listen to a phrase and compare manual checks with single-note microphone feedback.', previewLabel: 'Playing feedback' },
      'mixed-quiz': { name: 'Mixed quiz', hint: 'Practice several skills in one round', description: 'Mix guitar, ear and theory questions with topic-by-topic feedback.', previewLabel: 'Mixed quiz' },
      'melody-dictation': { name: 'Melodic dictation', hint: 'Hear and transcribe a short phrase', description: 'Replay short segments, then enter scale degrees, octaves and rhythm.', previewLabel: 'Melodic dictation' },
      'key-signature-drill': { name: 'Key signature drills', hint: 'Read, write and match key signatures', description: 'Identify key signatures on four clefs and find their relative keys.', previewLabel: 'Key signature drills' },
      'scale-drill': { name: 'Scale drills', hint: 'Hear, complete and order scale notes', description: 'Compare scale sounds and spellings, then find key notes on the fretboard.', previewLabel: 'Scale drills' },
      'chord-drill': { name: 'Chord drills', hint: 'Read, build and hear chords', description: 'Identify chord qualities and inversions or build a voicing on the fretboard.', previewLabel: 'Chord drills' },
      'interval-drill': { name: 'Interval drills', hint: 'Name, build and hear intervals', description: 'Practice intervals by notation, note spelling or ear with guitar and piano playback.', previewLabel: 'Interval drills' },
      'rhythm-drill': { name: 'Rhythm', hint: 'Read, complete, hear or tap a bar', description: 'Practice rhythm notation and timing with notes, rests and tap feedback.', previewLabel: 'Rhythm' },
      'sight-reading': { name: 'Sight-reading', hint: 'Read a note and find it on guitar', description: 'Practice reading notes, finding frets, and placing notes on a staff.', previewLabel: 'Sight-reading' },
      glossary: { name: 'Glossary', hint: 'Find symbols and techniques', description: 'Look up guitar terms in English or Chinese and play matching TAB examples.', previewLabel: 'Glossary' },
      'chord-progression': { name: 'Chord progressions', hint: 'Transpose an entire progression', description: 'Convert chords, Roman numerals or Nashville numbers and keep slash bass notes.', previewLabel: 'Chord progressions' },
      'interval-finder': { name: 'Interval finder', hint: 'Name and hear intervals', description: 'Pick two notes, hear their distance and find the inversion.', previewLabel: 'Interval finder' },
      'note-reference': { name: 'Note reference', hint: 'Compare notation and pitch', description: 'Connect piano, staff notation, solfege and guitar frets.', previewLabel: 'Note reference' },
      'circle-of-fifths': { name: 'Circle of fifths', hint: 'Explore keys', description: 'See key signatures and hear diatonic chords.', previewLabel: 'Circle of fifths' },
      sequence: {
        name: 'Three-note sequences',
        hint: 'Practice scale patterns',
        description: 'Practice scale patterns with a fretboard, numbered notation, and a click track.',
        previewLabel: 'Three-note sequences',
      },
    },
    accessibility: {
      heading: 'Accessibility',
      sound: 'Sound cues',
      motion: 'Reduce motion',
      previewSound: 'Play test cue',
      audioError: 'Could not play the test cue.',
    },
  },
  'zh-CN': {
    brand: '吉他助手',
    skipLink: '跳到主要内容',
    fretboardTitle: '互动指板',
    capo: { name: '变调夹计算器', hint: '查夹位和和弦按法', previewLabel: '变调夹计算器' },
    nav: {
      home: '吉他助手首页',
      main: '主导航',
      open: '打开导航',
      close: '关闭导航',
      language: '界面语言',
      inDevelopment: '开发中',
      moreSections: { drills: '专项自测', scores: '曲谱工具', audio: '音频工具', site: '站点' },
      groups: {
        tools: { name: '常用工具' },
        fretboard: { name: '指板' },
        theory: { name: '乐理工具', upcoming: [] },
        practice: { name: '练琴台' },
        more: { name: '更多' },
      },
    },
    home: {
      title: '吉他工具',
      quickTools: '常用工具',
      context: 'C 大调 · 标准调弦',
      noteGroups: '示例音组',
      fretboardAlt: '指板示例显示第 5 弦第 3 品的 C3 音',
      openPractice: '开始练习',
    },
    tools: {
      tuner: {
        name: '调音器',
        hint: '逐弦调音',
        description: '用音高反馈和参考音为六弦吉他做标准调弦。',
        previewLabel: '调音器',
      },
      metronome: {
        name: '节拍器',
        hint: '设置节拍速度',
        description: '设置速度和拍号，跟随节拍声或视觉拍点练习。',
        previewLabel: '节拍器',
      },
      chords: {
        name: '和弦库',
        hint: '查询和弦指法',
        description: '查找、筛选和试听吉他和弦指法。',
        previewLabel: '和弦库',
      },
      scales: { name: '音阶指型', hint: '连接相邻把位', description: '查找音阶、试听路线并定位换把交接点。', previewLabel: '音阶指型' },
      'chord-practice': { name: '和弦跟练', hint: '练习换和弦', description: '提前看下一指法，跟拍练习换和弦。', previewLabel: '和弦跟练' },
      'strum-practice': { name: '扫弦跟练', hint: '编排扫弦节奏', description: '按节拍练习扫弦、闷音和重音。', previewLabel: '扫弦跟练' },
      'arpeggio-practice': { name: '音阶琶音跟练', hint: '练转位和换把', description: '沿指板和六线谱练音阶、三和弦及转位。', previewLabel: '音阶琶音跟练' },
      'fretboard-memory': { name: '指板记忆', hint: '练音名和弦品', description: '从音名、指板及六线谱练弦品定位。', previewLabel: '指板记忆' },
      'jam-track': { name: '即兴伴奏', hint: '跟伴奏练目标音', description: '可锁调重抽的吉他、贝斯和鼓伴奏。', previewLabel: '即兴伴奏' },
      'technique-practice': { name: '技巧跟练', hint: '练滑音和手指动作', description: '用带指序和技巧标记的六线谱练习发音。', previewLabel: '技巧跟练' },
      'practice-routine': { name: '练琴流程', hint: '安排练习顺序', description: '编排计时或按轮数完成的练习步骤。', previewLabel: '练琴流程' },
      arrangement: { name: '伴奏编排', hint: '编段落、鼓点和分轨混音', description: '编辑和弦、时值和鼓点，循环、混音并导出 MIDI 或 WAV。', previewLabel: '伴奏编排' },
      'slow-loop': { name: '慢放循环', hint: '截取乐句，可减速移调', description: '打开本地音频，拖动 A/B 端点，独立调整速度和音高。', previewLabel: '慢放循环' },
      recording: { name: '录音对照', hint: '对齐后切换示范和录音', description: '录一段或导入两段音频，对齐波形，切换监听并下载 WAV。', previewLabel: '录音对照' },
      instruments: { name: '虚拟乐器', hint: '按品、扫弦、弹独奏', description: '在木吉他、电吉他、贝斯和尤克里里琴面演奏，或用实录音垫弹小提琴、钟琴和木琴。', previewLabel: '虚拟乐器' },
      offline: { name: '离线使用', hint: '下载可离线打开的工具包', description: '提前缓存网页、音色和练习，断网后还能打开工具。', previewLabel: '离线使用' },
      'tab-editor': { name: '六线谱编辑器', hint: '录入弦品、时值和技巧', description: '写六线谱并试听，支持休止、滑音、撤销和文本 TAB。', previewLabel: '六线谱编辑器' },
      'chord-sheet': { name: '和弦歌词谱', hint: '编辑、移调和打印 ChordPro', description: '预览和弦与歌词，保留分段和斜线低音，可滚动弹唱。', previewLabel: '和弦歌词谱' },
      'score-player': { name: '曲谱播放器', hint: '打开多轨谱并循环小节', description: '打开 MusicXML 或 Guitar Pro，可选轨、独奏、变速和循环。', previewLabel: '曲谱播放器' },
      'playing-feedback': { name: '真琴反馈', hint: '跟弹、唱回和单音核对', description: '跟弹或唱回短句，可手动核对，也可用麦克风查看可靠单音及大致拍点。', previewLabel: '真琴反馈' },
      'mixed-quiz': { name: '混合小测', hint: '组合多种题型', description: '混合指板、听辨和乐理题，按题型回看这一轮。', previewLabel: '混合小测' },
      'melody-dictation': { name: '旋律听写', hint: '听主音并逐音填写', description: '分段重听，在音符格填写级数、八度和拍长，标出缺位。', previewLabel: '旋律听写' },
      'key-signature-drill': { name: '调号自测', hint: '识调、写调号和找关系调', description: '用四种谱号练升降顺序，查同一调号对应的关系调。', previewLabel: '调号自测' },
      'scale-drill': { name: '音阶自测', hint: '听辨、补音和排序', description: '核对音阶的实响、拼写和级数，答后在指板上定位差异音。', previewLabel: '音阶自测' },
      'chord-drill': { name: '和弦自测', hint: '认和弦、听转位、构造指法', description: '看谱、听辨或点弦品，核对和弦品质、最低音和组成音。', previewLabel: '和弦自测' },
      'interval-drill': { name: '音程自测', hint: '看谱、构造和听辨音程', description: '练音程的拼写和听感，答后可用木吉他或钢琴对照。', previewLabel: '音程自测' },
      'rhythm-drill': { name: '节奏', hint: '读时值、补小节、听写和跟敲', description: '练音符和休止的时值，用空格或触屏跟敲并查看早晚。', previewLabel: '节奏' },
      'sight-reading': { name: '视谱', hint: '读谱找音和弦品', description: '从谱面找实响弦品、辨认音名，或把指定音填回谱面。', previewLabel: '视谱' },
      glossary: { name: '术语索引', hint: '查记号和技法', description: '用中英文或符号搜索，查看并试听吉他谱例。', previewLabel: '术语索引' },
      'chord-progression': { name: '和弦进行', hint: '整段移调和查级数', description: '转换和弦名、罗马级数和 Nashville 数字，保留斜线低音。', previewLabel: '和弦进行' },
      'interval-finder': { name: '音程查找', hint: '查音程和转位', description: '点琴键或指板选音，试听音程并查看转位。', previewLabel: '音程查找' },
      'note-reference': { name: '音名对照', hint: '查实响和记谱', description: '联动琴键、谱表、简谱和吉他指板。', previewLabel: '音名对照' },
      'circle-of-fifths': { name: '五度圈', hint: '查调号和调内和弦', description: '对照调号、调性并试听调内和弦。', previewLabel: '五度圈' },
      sequence: {
        name: '三音模进',
        hint: '跟练音阶模进',
        description: '结合指板、简谱和节拍，练习音阶中的三音模进。',
        previewLabel: '三音模进',
      },
    },
    accessibility: {
      heading: '辅助功能',
      sound: '声音提示',
      motion: '减少动效',
      previewSound: '试听提示音',
      audioError: '无法播放提示音。',
    },
  },
};
