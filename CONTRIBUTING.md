# Contributing to Guitar Assistant

Try a tool with an instrument, report a problem, improve a translation, or propose a change. English and Simplified Chinese contributions are welcome.

## Issues and pull requests

1. Describe the player’s task and what should happen. For microphone or playback reports, include the instrument, tuning, device, OS, browser, and steps to reproduce. Share a recording only if you are comfortable publishing it and have permission to share it.
2. Fork the repository, create a focused branch, and run `npm ci` with Node.js 24. Use `npm run dev` during development and run `npm test`, `npm run build` and `npm run verify:release` before submitting.
3. Explain the player-facing change, how you verified it, and any device coverage still pending. Include screenshots for interface changes and known expected results for music calculations. Update the relevant feature and acceptance documents for behavior changes.

## Development standards

- **Start with a player task.** Define the interaction, expected feedback, and an acceptance case that can be tried with an instrument. Follow the [feature catalog](docs/SITE_FEATURES.md) and [development plan](docs/DEVELOPMENT_PLAN.md).
- **Reuse the music model.** Follow the [instrument profiles](docs/PROJECT_INIT.md) and [fretboard specification](docs/FRETBOARD_SPEC.md). Use sounding pitch for playback, preserve string order, validate fret markers and model-specific fret counts, keep physical and capo-relative frets distinct, and use the matching instrument sound. Check strong harmonics and octave errors for tuners.
- **Keep controls readable while playing.** Fit primary actions at 320 and 390 pixels. Keep the black-and-gold visual style, use English by default, maintain Chinese translations, support touch and keyboard, and pair color with a text or shape cue.
- **Keep audio local.** Start microphone and playback from a user action. Release the microphone on stop or exit. Document the source and redistribution terms for every bundled asset.
- **Verify the static build.** Check direct links and refresh under a GitHub Pages project path. Use regression tests for calculations and detection. Record the devices used for audio, touch, and microphone acceptance.

## 中文贡献指南

欢迎贡献真琴试用反馈、界面和翻译改进、乐理数据、测试及代码。

1. 先描述弹琴时要完成的任务以及预期结果。调音或播放问题请附上乐器、调弦、操作系统、浏览器和复现步骤。分享录音前确认可以公开。
2. Fork 仓库后单独开分支。使用 Node.js 24，运行 `npm ci`、`npm run dev`。提交前通过 `npm test`、`npm run build` 和 `npm run verify:release`，在 PR 写明改动、复现和验收结果。
3. 音高、调弦和指板复用现有模型。按[初始化规范](docs/PROJECT_INIT.md)和[指板规范](docs/FRETBOARD_SPEC.md)核对弦序、品记、实际品数、实响、夹位和音色。
4. 保持黑金扁平界面，补齐英文和简体中文。核对 320／390 像素布局、键盘焦点、触屏操作和文字提示。麦克风由用户操作开启，停止或离页时释放。
5. 验证 GitHub Pages 项目子路径的直达和刷新。说明真琴、真机及浏览器的实测范围，更新[功能清单](docs/SITE_FEATURES.md)和[开发验收计划](docs/DEVELOPMENT_PLAN.md)。新增素材注明来源和再分发许可。
