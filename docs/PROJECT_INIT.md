# Guitar Assistant · 项目初始化规范

这份文档供接手项目或开发新工具时使用。先核对乐器的弦序、品数、调弦、实响、记谱和音色，再设计控件和写验收用例。用[功能清单](SITE_FEATURES.md)确认玩家要完成的任务，用[开发计划](DEVELOPMENT_PLAN.md)确认当前事项和验收状态。

## 项目约定

- 面向拿琴练习、查音、找指法、弹唱和编配的玩家。每个交付至少支持一项可以用真琴验证的完整操作。
- 默认英文，可切换简体中文。沿用黑金扁平样式，触屏和键盘可完成主要操作。音符选中标记使用等宽等高的实心圆，同音位置用空心圆。
- GitHub Pages 静态部署，支持项目子路径及工具直达链接。自有源码和测试公开。使用本站打包的录音，记录来源、授权和处理方式。工具状态按当前页面管理，音频播放由用户操作触发。
- 每次只推进当前交付项。按开发计划自测，记录版本、验证范围和预览，确认 Pages 部署后进入下一项。

## 首批乐器档案

品数列是产品提供的实际规格选项。选择时以玩家手上的型号为准。括号内是应用初始值，显示范围单独设置。

| 乐器 | 弦序与标准空弦实响 | 互动指板选项 | 代表试听音色 |
| --- | --- | --- | --- |
| 六弦木吉他 | 6→1，E2、A2、D3、G3、B3、E4 | 19、20、21 品（20）；标准或 Drop D；全夹 | 钢弦木吉他实录 |
| 六弦电吉他 | 6→1，E2、A2、D3、G3、B3、E4 | 21、22、24 品（24）；标准或 Drop D；全夹 | 电吉他音箱清音实录 |
| 尤克里里 | 4→1，高 G 为 G4、C4、E4、A4；低 G 为 G3、C4、E4、A4 | 12、15、17、18、19、20 品（18）；高 G 或低 G；首版查音 | Tenor 尤克里里实录 |
| 四弦电贝斯 | 4→1，E1、A1、D2、G2 | 20、21、22、24 品（20）；标准调弦；首版查音 | 电贝斯拨片实录 |

厂商规格用于核对型号差异。Martin D-28 为 20 品，Fender Player II Stratocaster 为 22 品，Ibanez RG550 为 24 品。[Martin D-28](https://www.martinguitar.com/guitars/standard-series/D-28.html) · [Fender Stratocaster](https://www.fender.com/products/player-ii-stratocaster) · [Ibanez RG550](https://www.ibanez.com/usa/products/detail/rg550_00_04.html)

Kala KA-15S 为 12 品、KA-15T 为 18 品。Fender Player II Precision Bass 为 20 品、Ibanez SR300E 为 24 品。[Kala KA-15S](https://kalabrand.com/products/ka-15s) · [Kala KA-15T](https://kalabrand.com/products/satin-mahogany-tenor) · [Fender Precision Bass](https://www.fender.com/products/player-ii-precision-bass) · [Ibanez SR300E](https://www.ibanez.com/usa/products/detail/sr300e_1p_05.html)

虚拟乐器复用表中的调弦、实响和夹位计算，整琴图的实际品数按素材核对。钢弦 20 品、尼龙弦 19 品、单／双线圈电吉他各 22 品，另保留 24 品电吉他。Tenor 演奏台对应 19 品照片，四弦贝斯为 20 品。尼龙弦用独立的古典吉他实录。小提琴按 G3–D4–A4–E5 选弦，钟琴和木琴按实响定音。[虚拟乐器交互及扩展音域](VIRTUAL_INSTRUMENTS_SPEC.md)

## 弦、品与音高

品记位置、单点双点、局部把位、镜像和各工具接入的详细约定见[共用指板规范](FRETBOARD_SPEC.md)。

- **按弦号存调弦**。表中 6→1 或 4→1 是实体弦序。尤克里里高 G 四弦的 G4 比三弦 C4 高，保持弦序才能正确查指板和弦品。右手指板一弦在上，左手布局镜像只改变品位的左右顺序。[Kala 高 G 和低 G](https://support.kalabrand.com/hc/en-us/articles/360028870411-What-Is-The-Difference-Between-High-G-and-Low-G-Tuning)
- **调弦和琴型独立**。Drop D 只把六弦 E2 降到 D2，另外五弦保持原音；标准四弦贝斯和吉他里的 E、A、D、G 相差一个八度。琴身品数也独立于调弦、左右手和音色。[Fender Drop D](https://www.fender.com/articles/setup/drop-d-tuning-on-guitar) · [Fender 贝斯手册](https://jp-support.fender.com/hc/ja/article_attachments/360020767611)
- **实响和记谱分开**。计算与试听采用十二平均律，A4 = 440 Hz。物理品位每加一品，实响升一半音。十二品升一八度，二十四品升两八度。吉他谱常把实际 E4 写成 E5；播放、调音、同音查询仍用 E4。等音的实响可相同，拼写题仍保留所写音名。[LilyPond 品弦乐器记谱](https://lilypond.org/doc/v2.24/Documentation/notation/common-notation-for-fretted-strings.html)
- **实际品数和画面区间独立**。「实际品数」决定可用弦品。「显示到」默认 12 品，另可选适用的局部范围或全指板。同音和音名查询覆盖整个实际指板，点高把位结果自动展开并跳到该品。超出琴身或被夹位挡住的位置无法选中。指板以点击和定位为目标，品格宽度为示意。
- **区分物理品位与相对夹位**。全夹在实际 N 品时，新空弦位于实际 N 品，相对品数为 0。在变调夹上方按实际 M 品，绝对音高是裸琴空弦升 M 个半音。缩小画面可见范围保留夹位；切到无法保留夹位的琴型规格时解除。首版木吉他、电吉他可用全夹，贝斯、尤克里里作为独立乐器档案支持各自的调弦和指板。
- **匹配音高与音色**。播放入口统一用所选位置的实响和当前乐器。高品超出参考样本音域时选最邻近的同类录音移调。快点多个音时结束上一音，静音开关仍允许查音、定位。具体录音及授权见[互动指板音色来源](FRETBOARD_AUDIO.md)。

## 代码入口和扩展

| 负责内容 | 位置 |
| --- | --- |
| 音名、八度、等音、频率、吉他记谱 | [src/music/pitch.ts](../src/music/pitch.ts) |
| 弦号、物理／相对品位计算、六弦和弦指法 | [src/music/guitar.ts](../src/music/guitar.ts) |
| 各琴型品数、调弦、指板位置、同音查询 | [src/music/fretboard.ts](../src/music/fretboard.ts) |
| 试听样本选音、速率、取消和缓存 | [src/music/note-player.ts](../src/music/note-player.ts) |
| 页面、控件和可见范围 | [src/Fretboard.tsx](../src/Fretboard.tsx) |

扩展型号先补档案和已知音高用例，再接导航、指板、调音器或曲谱。五弦贝斯、七弦电吉他和 Baritone 尤克里里需要单独核对调弦和音域。已有六弦或四弦档案按当前支持范围显示。

## 初始化和验收

使用支持原生 TypeScript 测试的 Node.js 22.12+ 环境。安装依赖用 `npm ci`，本地开发用 `npm run dev`，提交复验前用 `npm run build` 和 `npm test`，产物本地预览用 `npm run preview`。

| 操作 | 可复验的结果 |
| --- | --- |
| 电吉他选 24 品，展开全指板并点一弦 24 品 | 显示 E6，播放清音样本对齐 E6；切到 22 品时不再显示或匹配 24 品 |
| 默认显示到 12 品，24 品电吉他查 E6 | 找到一弦 24 品，点结果能展开并定位 |
| 标准木吉他六弦五品、五弦空弦；再切 Drop D | 前两者同为 A2。Drop D 下六弦五品为 G2、七品为 A2 |
| 六弦吉他夹二品，点五弦新空弦及实际五品 | 分别为 B2、D3。夹后空弦为相对 0、实际 2 |
| 尤克里里切高 G、低 G，再切到 12 品 | 四弦空弦为 G4、G3。12 品规格无第 13 品 |
| 四弦贝斯先选 20 品，再选 24 品 | 四弦空弦 E1；24 品规格一弦 24 品为 G4 |
| 切乐器、改品数、缩显示范围 | 当前选择仅在实体位置无效时清除；缩显示范围保留当前夹位 |
| 在手机窄屏点高把位结果，切换 EN／中文 | 指板区域可横滑，完整页面不横向溢出；语言切换保留配置，音符标记为正圆 |
