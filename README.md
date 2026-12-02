# Guitar Assistant

[Open the app](https://kamiorz.github.io/GuitarAssistant/) · [Screenshots](#screenshots) · [简体中文](#中文介绍) · [Contributing](CONTRIBUTING.md) · [Douyin](#douyin)

Guitar Assistant is an open-source browser toolkit for guitar players. Tune up, set a practice tempo, find capo positions and chord voicings, and explore scales across the fretboard. The site opens in English and can switch to Simplified Chinese. The tuner processes microphone input in the browser. You can use the tools without an account.

Open the **Tools**, **Fretboard**, **Theory**, **Practice**, or **More** menu to launch the published tools. Upcoming features are marked **In development**.

## Screenshots

[![Virtual instruments with a C chord marked on the steel-string guitar / 选中 C 和弦的钢弦吉他演奏台](docs/screenshots/virtual-instruments.webp)](https://kamiorz.github.io/GuitarAssistant/instruments/)

| Interactive fretboard · 互动指板 | Circle of fifths · 五度圈 |
| --- | --- |
| [![Interactive fretboard showing A4 and matching positions](docs/screenshots/interactive-fretboard.webp)](https://kamiorz.github.io/GuitarAssistant/fretboard/) | [![Circle of fifths with C major selected](docs/screenshots/circle-of-fifths.webp)](https://kamiorz.github.io/GuitarAssistant/circle-of-fifths/) |
| **Three-note sequences · 三音模进** | **Tuner · 调音器** |
| [![Three-note sequence exercise with fretboard and numbered notation](docs/screenshots/three-note-sequences.webp)](https://kamiorz.github.io/GuitarAssistant/sequence/) | [![Guitar tuner set to the low E string](docs/screenshots/tuner.webp)](https://kamiorz.github.io/GuitarAssistant/tuner/) |

## Available tools

- [x] [Interactive fretboard](https://kamiorz.github.io/GuitarAssistant/fretboard/) for acoustic guitar, electric guitar, ukulele, and bass. Tap a fret to hear its pitch, find matching notes, and explore tunings and capo positions.
- [x] [Capo calculator](https://kamiorz.github.io/GuitarAssistant/capo/) for standard six-string acoustic guitar. Match chord shapes to a sounding key and transpose chord lists.
- [x] [Six-string tuner](https://kamiorz.github.io/GuitarAssistant/tuner/) with manual string selection, a centered green in-tune indicator, and acoustic or electric reference tones. Real-instrument feedback is welcome.
- [x] [Metronome](https://kamiorz.github.io/GuitarAssistant/metronome/) with tap tempo, time signatures, subdivisions, downbeat accents, and three click sounds.
- [x] [Chord library](https://kamiorz.github.io/GuitarAssistant/chords/) with 12 roots and 38 chord types, slash chords, playable voicings, and reverse lookup from a set of notes. Audition voicings on acoustic or electric guitar.
- [x] [Scale patterns](https://kamiorz.github.io/GuitarAssistant/scales/) with 12 scale types, five movable shapes for each pentatonic scale, and highlighted shared frets for position shifts. Audition ascending, descending, and round-trip routes or find scales from notes and chord symbols.
- [x] [Three-note sequences](https://kamiorz.github.io/GuitarAssistant/sequence/) with five C-major shapes, fixed or mixed note orders, numbered notation, a four-beat count-in, and group looping. A recorded acoustic guitar and a click track can be muted independently.
- [x] [Circle of fifths](https://kamiorz.github.io/GuitarAssistant/circle-of-fifths/) with printable key signatures, diatonic chords, guitar progression playback, key comparison, and direct links to chord voicings and scale patterns.
- [x] [Chord practice](https://kamiorz.github.io/GuitarAssistant/chord-practice/) with current and upcoming guitar voicings, adjustable beats per chord, practice loops, per-round tempo increases, and transposable presets.
- [x] English and Simplified Chinese interface with keyboard navigation and mobile layouts.

- [x] [Strumming practice](https://kamiorz.github.io/GuitarAssistant/strum-practice/) pairs an editable rhythm grid with acoustic downstrokes, upstrokes, muted attacks, rests, and accents. Loop straight, triplet, or swing subdivisions.

- [x] [Scale and arpeggio practice](https://kamiorz.github.io/GuitarAssistant/arpeggio-practice/) links playable three-string triad inversions and scale routes to synchronized TAB, fretboard notes, and a metronome.

- [x] [Fretboard recall](https://kamiorz.github.io/GuitarAssistant/fretboard-memory/) drills note finding, note naming, TAB positions, and technique destinations. Supports string limits, capo, Drop D, and an optional timer.

- [x] [Backing tracks](https://kamiorz.github.io/GuitarAssistant/jam-track/) combines guitar, bass and editable drums. Lock or randomize the arrangement, change keys on bar boundaries, and see target tones on the fretboard.

- [x] [Technique drills](https://kamiorz.github.io/GuitarAssistant/technique-practice/) offers original TAB for alternate picking, legato, slides, bends, harmonics, and more. Slow down and loop any part of a phrase.

- [x] [Practice routine](https://kamiorz.github.io/GuitarAssistant/practice-routine/) combines timed and round-based steps with reordering, pause and resume, and links to practice tools.

- [x] [Note reference](https://kamiorz.github.io/GuitarAssistant/note-reference/) links piano, staff, solfège, numbered notation, and playable guitar positions. Includes optional MIDI input and output.

- [x] [Interval finder](https://kamiorz.github.io/GuitarAssistant/interval-finder/) compares or builds intervals on piano keys and guitar frets, with inversion and three playback modes.

- [x] [Chord progressions](https://kamiorz.github.io/GuitarAssistant/chord-progression/) transposes chord names, Roman numerals and Nashville numbers while retaining slash bass notes and line breaks. Open the result in backing tracks.

- [x] [Glossary](https://kamiorz.github.io/GuitarAssistant/glossary/) searches bilingual guitar terms, abbreviations, and symbols. Play original TAB examples or open a related tool.

- [x] [Sight-reading](https://kamiorz.github.io/GuitarAssistant/sight-reading/) drills staff-to-fret, note naming, and writing notes on the staff. Compare sounding pitch, spelling, and valid guitar positions after answering.

- [x] [Rhythm drills](https://kamiorz.github.io/GuitarAssistant/rhythm-drill/) covers reading durations, completing bars, dictation and tapping in 4/4, 3/4 and 6/8. Shows early, late, missed and extra taps with optional calibration.

- [x] [Interval drills](https://kamiorz.github.io/GuitarAssistant/interval-drill/) combines staff reading, construction and ear training. Compare ascending, descending and simultaneous notes on acoustic guitar or piano.

- [x] [Chord drills](https://kamiorz.github.io/GuitarAssistant/chord-drill/) covers reading, listening, and fretboard construction for triads and sevenths. Compare root, quality, bass and inversion.

- [x] [Scale drills](https://kamiorz.github.io/GuitarAssistant/scale-drill/) covers ear training, missing notes and note order. Compare scale degrees, spellings and playable guitar positions.

- [x] [Key signature drills](https://kamiorz.github.io/GuitarAssistant/key-signature-drill/) read and write signatures on four clefs, practice relative keys and open the matching circle-of-fifths entry.

- [x] [Melodic dictation](https://kamiorz.github.io/GuitarAssistant/melody-dictation/) transcribes scale degrees, octaves and lengths in short and long phrases, with tonic, segment replay and missing-note feedback.

- [x] [Mixed quiz](https://kamiorz.github.io/GuitarAssistant/mixed-quiz/) combines seven drill topics with round size, difficulty, optional time limits, and immediate or end-of-round review.

- [x] [Playing feedback](https://kamiorz.github.io/GuitarAssistant/playing-feedback/) compares manual checks and single-note microphone measurements for play-along and sing-back phrases. Microphone paths were tested with synthetic input.

- [x] [Score player](https://kamiorz.github.io/GuitarAssistant/score-player/) loads MusicXML and Guitar Pro locally, displays staff and TAB, and supports track solo/mute, bar loops, speed and project download.

- [x] [Chord sheets](https://kamiorz.github.io/GuitarAssistant/chord-sheet/) edits and previews ChordPro locally, transposes slash chords without disrupting lyrics, and supports scrolling, printing and download.

- [x] [Tab editor](https://kamiorz.github.io/GuitarAssistant/tab-editor/) writes and plays six-string TAB with open strings, rests, chords and techniques. Import ASCII TAB, confirm durations, and undo or redo edits.

- [x] [Backing-track arranger](https://kamiorz.github.io/GuitarAssistant/arrangement/) edits sections, chord lengths, drum steps and voicings. Loop or mix tracks, open a MIDI reference, or export MIDI and WAV mixes or stems.

- [x] [Virtual instruments](https://kamiorz.github.io/GuitarAssistant/instruments/) · Fret, pluck and sweep directly on the full instrument. Choose steel-string guitar, classical guitar, 22- or 24-fret electric guitar, or bass. Zoom in on the fretboard or strings.

- [x] [Slowdown and looping](https://kamiorz.github.io/GuitarAssistant/slow-loop/) · Open local audio, drag A/B points, slow down without changing pitch, and tune the beat grid.

- [x] [Recording comparison](https://kamiorz.github.io/GuitarAssistant/recording/) · Align a reference and a recording, switch or layer the two tracks, and export the take to WAV.

- [x] [Tool search](https://kamiorz.github.io/GuitarAssistant/#tool-search) · Find tools by English or Chinese names, aliases, chord symbols, and supported formats.

- [x] [Offline tools](https://kamiorz.github.io/GuitarAssistant/offline/) · Download the site and its built-in audio, scores and practice material before going offline.

## Roadmap

- [ ] **Everyday tools** — more tunings and automatic string selection for the tuner.
- [ ] **Fretboard** — expanded scale shapes and additional voicings.
- [ ] **Device coverage** — test additional browsers and physical instruments, microphones and MIDI devices.

See the [release checks](docs/RELEASE_CHECKS.md) for browser coverage, file formats and test inputs, and the [changelog](CHANGELOG.md) for version history.

The [feature catalog](docs/SITE_FEATURES.md) and [development plan](docs/DEVELOPMENT_PLAN.md) document the full scope and acceptance checks in Chinese.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run verify:release
npm run preview
```

Vite serves development and preview URLs in the terminal. The tuner needs localhost or HTTPS for microphone access. The Pages workflow tests and builds the site before deploying the static output from `main`.

## Contribute

Players, designers, translators, and developers are welcome. A tuner report with your instrument, browser, device, and steps to reproduce is just as useful as a code change. Open an [issue](https://github.com/KamiOrz/GuitarAssistant/issues/new) with a use case or send a pull request. See the [development standards](CONTRIBUTING.md) for instrument models, browser audio, interface details, and acceptance tests.

## License

Project code and original documentation use the [MIT License](LICENSE). Instrument samples use CC0 1.0. Instrument images retain their individual terms in the [virtual instrument credits](public/licenses/virtual-instruments.html). See the [audio credits](docs/FRETBOARD_AUDIO.md) and [third-party notices](public/licenses/README.md) for sources and license texts.

## 中文介绍

[打开中文版](https://kamiorz.github.io/GuitarAssistant/?lang=zh-CN) · [网页截图](#screenshots) · [贡献指南](CONTRIBUTING.md#中文贡献指南)

Guitar Assistant 是给吉他爱好者用的开源网页工具集。可以调弦、打节拍、找变调夹位置，也能查和弦指法、试听音阶和练换把。界面默认英文，支持简体中文。调音分析在浏览器内完成，打开网页即可使用。

从「常用工具」「指板」「乐理工具」或「练琴台」菜单打开已上线的功能。尚未上线的功能在所属菜单标为「开发中」。

### 已实现

- [x] [互动指板](https://kamiorz.github.io/GuitarAssistant/fretboard/?lang=zh-CN) · 支持木吉他、电吉他、尤克里里和贝斯，可点弦品试听、找同音、切换调弦。
- [x] [变调夹计算器](https://kamiorz.github.io/GuitarAssistant/capo/?lang=zh-CN) · 面向标准六弦木吉他，换算按法、夹位和实响调，支持整组和弦移调。
- [x] [六弦调音器](https://kamiorz.github.io/GuitarAssistant/tuner/?lang=zh-CN) · 手动选弦、绿色居中指示、木吉他和电吉他参考音。欢迎提供真琴复验反馈。
- [x] [节拍器](https://kamiorz.github.io/GuitarAssistant/metronome/?lang=zh-CN) · 点按测速、拍号、细分、首拍重音和三种音色。
- [x] [和弦库](https://kamiorz.github.io/GuitarAssistant/chords/?lang=zh-CN) · 12 个根音、38 种和弦类型，支持斜线和弦、音组反查，以及木吉他和电吉他的指法试听。
- [x] [音阶指型](https://kamiorz.github.io/GuitarAssistant/scales/?lang=zh-CN) · 12 种音阶，大小调五声各有五套可移调指型。可对照共用弦品练换把，试听上行、下行或往返，也可输入音名或和弦反查音阶。
- [x] [三音模进](https://kamiorz.github.io/GuitarAssistant/sequence/?lang=zh-CN) · C 大调五套指型，支持固定排列、混排、四拍预备、简谱同步及指定组循环。木吉他示范和节拍声可独立关闭。
- [x] [五度圈](https://kamiorz.github.io/GuitarAssistant/circle-of-fifths/?lang=zh-CN) · 可查调号、比较调性、试听调内和弦及进行，并直接打开相应指法或音阶。支持打印当前调。
- [x] [和弦跟练](https://kamiorz.github.io/GuitarAssistant/chord-practice/?lang=zh-CN) · 同时预览当前指法和下一指法，支持自编和弦、整组移调、小节循环和逐轮提速。
- [x] 中英文切换、移动端布局和键盘导航。

- [x] [扫弦跟练](https://kamiorz.github.io/GuitarAssistant/strum-practice/?lang=zh-CN) · 自编下扫、上扫、闷音、休止和重音，可练直拍、三连音及摇摆细分。

- [x] [音阶琶音跟练](https://kamiorz.github.io/GuitarAssistant/arpeggio-practice/?lang=zh-CN) · 查三弦三和弦转位，按实际弦品练音阶和琶音，指板、六线谱和声音同步。

- [x] [指板记忆](https://kamiorz.github.io/GuitarAssistant/fretboard-memory/?lang=zh-CN) · 看音找品、看品认音、TAB 落点和技法题，支持限定弦号、Drop D、变调夹及每题限时。

- [x] [即兴伴奏](https://kamiorz.github.io/GuitarAssistant/jam-track/?lang=zh-CN) · 吉他、贝斯及可编辑鼓点，可锁调重抽、定时换调并查看指板目标音。

- [x] [技巧跟练](https://kamiorz.github.io/GuitarAssistant/technique-practice/?lang=zh-CN) · 交替拨弦、击勾、滑音、推弦、泛音等原创练习，支持调速、指序和任意片段循环。

- [x] [练琴流程](https://kamiorz.github.io/GuitarAssistant/practice-routine/?lang=zh-CN) · 自编计时和轮数任务，支持排序、暂停、续练和打开关联工具。

- [x] [音名对照](https://kamiorz.github.io/GuitarAssistant/note-reference/?lang=zh-CN) · 联动琴键、五线谱、唱名、简谱和可试听的吉他弦品，支持连接 MIDI 设备。

- [x] [音程查找](https://kamiorz.github.io/GuitarAssistant/interval-finder/?lang=zh-CN) · 点琴键或指板对照两音，也能构造音程、试转位，试听上行、下行或双音。

- [x] [和弦进行](https://kamiorz.github.io/GuitarAssistant/chord-progression/?lang=zh-CN) · 支持和弦名、罗马级数及 Nashville 数字，整段移调时保留斜线低音和分行，可送入即兴伴奏。

- [x] [术语索引](https://kamiorz.github.io/GuitarAssistant/glossary/?lang=zh-CN) · 按中英文、缩写或符号查演奏说明，可试听原创六线谱示例并打开相关工具。

- [x] [视谱](https://kamiorz.github.io/GuitarAssistant/sight-reading/?lang=zh-CN) · 读谱找弦品、读谱认音、看音填谱，答后核对实响、拼写和正确落点。

- [x] [节奏自测](https://kamiorz.github.io/GuitarAssistant/rhythm-drill/?lang=zh-CN) · 练读时值、补小节、节奏听写和跟敲，可按毫秒核对早晚、漏敲和多敲。

- [x] [音程自测](https://kamiorz.github.io/GuitarAssistant/interval-drill/?lang=zh-CN) · 看谱、构造和听辨，支持钢琴或木吉他，可对听正确音程和你的答案。

- [x] [和弦自测](https://kamiorz.github.io/GuitarAssistant/chord-drill/?lang=zh-CN) · 支持看谱、听辨和指板构造，可选柱式或分解试听，答后核对根音、品质、最低音和转位。

- [x] [音阶自测](https://kamiorz.github.io/GuitarAssistant/scale-drill/?lang=zh-CN) · 支持听辨、补音和排序，答后可找差异音的级数、拼写及弦品。

- [x] [调号自测](https://kamiorz.github.io/GuitarAssistant/key-signature-drill/?lang=zh-CN) · 四种谱号下练识调、写调号和关系调，可打开五度圈对照。

- [x] [旋律听写](https://kamiorz.github.io/GuitarAssistant/melody-dictation/?lang=zh-CN) · 试听主音并分段重听，逐格填写级数、八度和拍长，答后定位缺位和错误。

- [x] [混合小测](https://kamiorz.github.io/GuitarAssistant/mixed-quiz/?lang=zh-CN) · 可混合七种题型，按需限时，选择即时或整轮反馈，结算后重练有错的题型。

- [x] [真琴反馈](https://kamiorz.github.io/GuitarAssistant/playing-feedback/?lang=zh-CN) · 跟弹、唱回和手动核对；单音麦克风测量已用合成输入和模拟设备自测。

- [x] [曲谱播放器](https://kamiorz.github.io/GuitarAssistant/score-player/?lang=zh-CN) · 本地打开 MusicXML 或 Guitar Pro，支持五线谱及 TAB、选轨、独奏、循环小节、变速和项目导出。

- [x] [和弦歌词谱](https://kamiorz.github.io/GuitarAssistant/chord-sheet/?lang=zh-CN) · 编辑和移调 ChordPro，保留歌词、分段和斜线低音，支持滚动、打印及下载。

- [x] [六线谱编辑器](https://kamiorz.github.io/GuitarAssistant/tab-editor/?lang=zh-CN) · 录入时值、空弦、休止、同拍和弦及技巧，支持文本 TAB 导入、试听及撤销重做。

- [x] [伴奏编排](https://kamiorz.github.io/GuitarAssistant/arrangement/?lang=zh-CN) · 编辑段落、和弦、鼓点和指法，支持循环、分轨混音、MIDI 参考和 MIDI／WAV 导出。

- [x] [虚拟乐器](https://kamiorz.github.io/GuitarAssistant/instruments/?lang=zh-CN) · 在整琴上按品、拨弦和扫弦，可放大琴颈或琴弦。可选钢弦木吉他、古典吉他、22／24 品电吉他和贝斯。

- [x] [慢放循环](https://kamiorz.github.io/GuitarAssistant/slow-loop/?lang=zh-CN) · 打开本地音频，拖动 A/B，分别调整速度和音高，修正拍点并对齐循环。

- [x] [录音对照](https://kamiorz.github.io/GuitarAssistant/recording/?lang=zh-CN) · 录制或导入后按时间对齐示范，切换或叠听，检查输入并下载 WAV。

- [x] [工具搜索](https://kamiorz.github.io/GuitarAssistant/?lang=zh-CN#tool-search) · 搜索中英文别名、和弦名和文件格式，直接打开对应工具。

- [x] [离线使用](https://kamiorz.github.io/GuitarAssistant/offline/?lang=zh-CN) · 提前下载网页和内置音色，断网后仍可练琴。

### 未来功能

- [ ] **常用工具** · 调音器扩展调弦和自动选弦。
- [ ] **指板** · 扩展音阶指型和更多和弦按法。
- [ ] **设备覆盖** · 更多浏览器、实体麦克风和 MIDI 设备复测。

[版本记录](CHANGELOG.md) · [浏览器兼容、格式和复现样例](docs/RELEASE_CHECKS.md)

欢迎一起做。会弹琴、愿意试用、擅长设计或翻译，都可以从一条真实使用反馈开始。可以[提 Issue](https://github.com/KamiOrz/GuitarAssistant/issues/new)或发 Pull Request，也可以先看[功能清单](docs/SITE_FEATURES.md)、[开发验收计划](docs/DEVELOPMENT_PLAN.md)和[开发标准](CONTRIBUTING.md#中文贡献指南)。

本地使用 Node.js 24，依次运行 `npm ci` 和 `npm run dev`。提交前运行 `npm test` 和 `npm run build`。项目代码及原创文档使用 [MIT 许可](LICENSE)，乐器录音的来源见[音色说明](docs/FRETBOARD_AUDIO.md)，照片各自的许可见[虚拟乐器素材](public/licenses/virtual-instruments.html)。

## Douyin

Follow **Guitar Assistant** on Douyin. · 欢迎在抖音关注 **吉他助手**，抖音号 `89224504038`。

<a href="public/community/douyin-code.jpg"><img src="public/community/douyin-code.jpg" width="300" alt="Guitar Assistant Douyin code / 吉他助手抖音二维码" /></a>

[Open full-size code / 查看二维码原图](public/community/douyin-code.jpg)
