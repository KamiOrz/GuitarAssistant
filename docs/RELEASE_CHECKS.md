# Release checks / 发布复核

本记录对应 Guitar Assistant `0.1.0-dev.54`，2026-12-02（UTC+8）。兼容表列出实际覆盖的操作，同时给出可用的替代入口。

## 浏览器覆盖

| 环境 | 已验证 | 仍需复测或替代方式 |
| --- | --- | --- |
| macOS Chromium（Codex 内置浏览器） | 双语、键盘、320／390 像素布局。六线谱、曲谱、独立变速移调、双轨录音及 WAV、搜索、虚拟乐器扫弦与七种音色、Service Worker 模拟断网和更新 | 调音、真琴反馈与录音使用合成信号或模拟输入。实体麦克风、乐器或 MIDI 设备另测。 |
| macOS Safari 27.0.1 | 慢放循环载入示范、播放进度与暂停、曲谱播放器示范和启停 | 选用本地 PCM WAV 复测其他音频格式。录制、回环和 MIDI 硬件未实测。 |
| iPhone 16 Pro 模拟器，iOS 18.6 Safari | 中文首页、触控启动节拍器、下载离线包、停止测试服务器后直达指板并选音、虚拟木吉他点按启动和滑动扫弦 | 实体手机的麦克风、外放、存储回收和安装到主屏幕仍待测试。 |
| Android Chrome、桌面 Firefox 与 Edge | 作为后续设备验证目标 | 先核对指板、节拍器和模进，再复查录音、下载和离线。 |

- 麦克风取决于安全上下文、设备和用户授权。权限不可用时，可用调音参考音、真琴反馈手动模式或录音对照的双文件导入。[MediaDevices](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- Web MIDI 依浏览器和权限提供。音名对照支持鼠标、触屏和电脑键盘作为替代。[Web MIDI](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)
- 慢放循环用 AudioWorklet 做独立变速和移调。离线使用依赖 Service Worker 和浏览器存储；下载成功后离线入口会显示就绪。[Signalsmith Stretch](https://github.com/Signalsmith-Audio/signalsmith-stretch/tree/main/web) · [Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)

## 文件格式与复现

| 工具 | 可打开 | 可带走或验证方法 |
| --- | --- | --- |
| 曲谱播放器 | MusicXML、MXL、GP／GP3／GP4／GP5／GPX、项目 JSON，最多 20 MB | Guitar Assistant 项目 JSON。测试原生和压缩 MusicXML、生成的 GP、损坏文件与重开。 |
| 和弦歌词谱 | ChordPro 或文本 | ChordPro、打印或系统 PDF。用原生双段落带斜线低音谱复验移调。 |
| 六线谱编辑器 | 粘贴 ASCII TAB | 导出当前谱的文本。纯文本导入需要补齐或确认时值。 |
| 伴奏编排 | 标准 MIDI 参考 | MIDI、混音 PCM WAV 和鼓等分轨。 |
| 慢放循环 | 浏览器能解码的本地单／双声道音频，最多 80 MB、八分钟 | 可用原生 PCM WAV 复验。以 440 Hz 测试音检查 0.75× 降速和 +2 半音。 |
| 录音对照 | 同样的本地解码范围，或录入当次音频 | PCM WAV。录制封装由浏览器选择，停止或离页释放输入。 |

[可下载的样例和预期结果](../tests/fixtures/README.md)包含 MusicXML、损坏曲谱、ChordPro、ASCII TAB 及生成 440 Hz WAV 的命令。

## 构建、发布与素材

```sh
npm ci
npm test
npm run build
npm run verify:release
npm run preview -- --base /GuitarAssistant/
```

GitHub Actions 基于 Node.js 24 执行测试、构建、离线清单校验和 Pages 部署。产物检查核对菜单路由、语言入口所依赖的文件、项目子路径、离线内容指纹及关键许可。部署后可用 `npm run verify:release -- https://kamiorz.github.io/GuitarAssistant/` 比对本地同版本产物与线上文件。页面可直接打开和刷新：[GitHub Pages](https://kamiorz.github.io/GuitarAssistant/)。

源码、原生曲谱、题目、示范和测试按项目 MIT 授权。乐器录音目录有逐样本 CC0 来源。音符渲染用 alphaTab 1.9.0，音源为 SONiVOX SF3；变速和移调用 Signalsmith Stretch 1.3.2。其他运行时依赖的版本锁定于 [package-lock.json](../package-lock.json)。[第三方许可和素材署名](../public/licenses/README.md) · [音色清单](FRETBOARD_AUDIO.md) · [项目许可](../LICENSE)。
