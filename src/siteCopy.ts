import type { Locale } from './locale';

export const toolPages = ['tuner', 'metronome', 'chords', 'scales', 'sequence'] as const;

export type ToolPage = (typeof toolPages)[number];
export type NavGroup = 'fretboard' | 'theory' | 'more';

export interface SiteCopy {
  brand: string;
  skipLink: string;
  fretboardTitle: string;
  capo: { name: string; hint: string; previewLabel: string };
  nav: {
    home: string;
    main: string;
    tools: string;
    practice: string;
    open: string;
    close: string;
    language: string;
    planned: string;
    groups: Record<NavGroup, { name: string; upcoming: readonly string[] }>;
  };
  home: {
    title: string;
    quickTools: string;
    context: string;
    noteGroups: string;
    fretboardAlt: string;
    previewPractice: string;
  };
  toolPreview: { back: string; planned: string };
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
      tools: 'Tools',
      practice: 'Practice',
      open: 'Open navigation',
      close: 'Close navigation',
      language: 'Interface language',
      planned: 'Planned',
      groups: {
        fretboard: { name: 'Fretboard', upcoming: [] },
        theory: { name: 'Theory', upcoming: ['Circle of fifths', 'Note reference', 'Interval finder'] },
        more: { name: 'More', upcoming: ['Drills', 'Instruments', 'Score tools', 'Audio tools'] },
      },
    },
    home: {
      title: 'Guitar tools',
      quickTools: 'Quick tools',
      context: 'C major · Standard tuning',
      noteGroups: 'Example note groups',
      fretboardAlt: 'Example of C3 on the fifth string at fret three',
      previewPractice: 'Preview practice',
    },
    toolPreview: { back: 'Back to tools', planned: 'Planned tool' },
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
      sequence: {
        name: 'Three-note sequences',
        hint: 'Practice scale patterns',
        description: 'Practice scale patterns with a fretboard, numbered notation, and a click track.',
        previewLabel: 'Three-note sequences preview',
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
      tools: '常用工具',
      practice: '练琴台',
      open: '打开导航',
      close: '关闭导航',
      language: '界面语言',
      planned: '规划中',
      groups: {
        fretboard: { name: '指板', upcoming: [] },
        theory: { name: '乐理工具', upcoming: ['五度圈', '音名对照', '音程查找'] },
        more: { name: '更多', upcoming: ['专项自测', '虚拟乐器', '曲谱工具', '音频工具'] },
      },
    },
    home: {
      title: '吉他工具',
      quickTools: '常用工具',
      context: 'C 大调 · 标准调弦',
      noteGroups: '示例音组',
      fretboardAlt: '指板示例显示第 5 弦第 3 品的 C3 音',
      previewPractice: '预览练习',
    },
    toolPreview: { back: '返回工具列表', planned: '规划中的工具' },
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
      sequence: {
        name: '三音模进',
        hint: '跟练音阶模进',
        description: '结合指板、简谱和节拍，练习音阶中的三音模进。',
        previewLabel: '三音模进预览',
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
