# 调音器拾音稳定性调研

2026-11-30 · 对照版本 `0.1.0-dev.14`。本次检查上游源码，并用项目内的吉他录音回放当前检测链路。真机麦克风、房间噪声和设备处理另需现场复测。

## 开源方案

| 项目 | 采样和基频识别 | 怎样稳定读数 |
| --- | --- | --- |
| Chordbook Tuner（Web） | Web Audio 在取样前做高通、低通，然后每 50 ms 取 8192 点交给 Pitchy。Pitchy 用 FFT 计算自相关，按 McLeod Pitch Method（MPM）的 NSDF 选峰和插值，返回频率和清晰度。 | 分别检查音量、清晰度和频率范围。它仍用 `setInterval`，可作为现有采音方式的对照。[Chordbook 实现](https://github.com/chordbook/tuner/blob/main/src/index.ts) · [Pitchy 实现](https://github.com/ianprime0509/pitchy/blob/main/index.js) |
| Vibe Tuner（Web） | 麦克风连接 `AudioWorklet`，环形缓冲每收到 1024 个新样本分析最近 4096 点。用 YIN 找周期，并复查 2 倍、3 倍周期，处理拨弦泛音。以上参数取自处理器源码。 | 检测器同时输出频率、清晰度和 RMS。界面进一步筛选并做指数平滑，短时失去信号时保留上次显示，源码中的保留时间为 600 ms。这个时长需按本站调音动作重新评估。[采样和 YIN](https://github.com/dlustinov-gif/vibe-tuner/blob/main/public/pitch-processor.js) · [显示逻辑](https://github.com/dlustinov-gif/vibe-tuner/blob/main/src/App.tsx) |
| thetwom/Tuner（Android） | 用自相关找候选，结合 FFT 的频谱峰、相位和谐波校验基频。 | 按噪声水平和谐波能量筛选。平滑器容忍少量异常，连续异常后清理历史，另用缓冲积累新读数。[基频检测](https://github.com/thetwom/Tuner/blob/master/app/src/main/java/de/moekadu/tuner/notedetection/FrequencyDetectionCollectedResults.kt) · [信号筛选](https://github.com/thetwom/Tuner/blob/master/app/src/main/java/de/moekadu/tuner/notedetection/FrequencyEvaluator.kt) · [异常值处理](https://github.com/thetwom/Tuner/blob/master/app/src/main/java/de/moekadu/tuner/notedetection/OutlierRemovingSmoother.kt) |

## 首版能复现的现象

- Web Audio 请求关闭回声消除、自动增益和降噪。主线程每 60 ms 读一次 4096 点波形，44.1–48 kHz 时一窗约为 85–93 ms。检测器用归一化自相关、峰值插值和低频分量检查估计基频，并用固定 RMS门限挡住弱信号。通道状态和浏览器实际采音设置尚无诊断读数。[拾音实现](../src/music/tuner-input.ts#L49) · [基频实现](../src/music/tuner.ts#L47) · [媒体设备设置规范](https://www.w3.org/TR/mediacapture-streams/#dom-mediastreamtrack-getsettings)
- 稳定读数至少需要 4 个候选，最近候选跨度不得超过 15 音分。任意一个弱、静音或不清晰的结果会清空历史。单独输入一帧弱信号，已有读数立刻消失，约 240 ms 后才重新出现。这个行为可在脱离浏览器的情况下稳定复现。[读数跟踪](../src/music/tuner.ts#L94)
- 把项目内 6 段单弦录音解码成 48 kHz 单声道，用 4096 点窗、2880 点步长回放第一秒。原电吉他 B3 在约 0.42 s 首次出数，0.48 s 又回到识别中，约 0.72 s 恢复。将木吉他 E2 样本整体衰减 30 dB，约 0.24 s 首次出数，约 0.48 s 进入弱信号。时间按窗口起点统计，衰减用于对照输入电平，现场拾音结果仍需设备验证。[样本来源](FRETBOARD_AUDIO.md)

## 建议的改进顺序

1. **先改读数跟踪。** 捕捉新音时要求连续可信，稳定后容忍一两帧弱信号或离群点。短时缺帧降低指针亮度，区分即时读数和刚才的结果。持续静音、切弦、停止或可信的音高跳变要清掉旧读数。按实际检测间隔计时，并验证拧动弦钮时指针能及时跟上。
2. **再看输入信号。** 在开发诊断里查看实际输入轨道设置、音频上下文状态、RMS、背景噪声、清晰度、基频候选和帧间隔。对比固定门限和随背景噪声调整的门限，分别验证轻弹、尾音、风扇声和人声。预滤波单独对照，确保 E2 基频和有助于识别的泛音仍然可用。
3. **让算法用同一批样本竞争。** 以现有实现作基线，对照 Pitchy 的标准 MPM 和 YIN。重点测 E2 泛音强、实际 E3、快速换弦、轻弹、串弦、背景声和正常调弦时的缓慢音高变化。比较首个稳定读数时间、同次拨弦断读次数、误八度次数、静音误报和稳定段音分误差。保留真实演奏的录音片段作为测试输入，手机及桌面重跑实际麦克风链路。 [YIN 原论文](https://pubmed.ncbi.nlm.nih.gov/12002874/)
4. **按采样测量决定是否上 AudioWorklet。** 如果滚动或页面操作时帧间隔波动明显，对照固定步长的重叠窗口。尽量复用缓冲，只把分析结果发给界面，并在手机上检查处理耗时。AudioWorklet 解决主线程调度对取帧的影响，信号幅度、误八度和读数清空仍需分别处理。[Web Audio 规范](https://www.w3.org/TR/webaudio-1.0/#AudioWorklet)

## 读数跟踪复验（0.1.0-dev.15）

- 电吉他 B3 录音在 480 ms 处有一帧异常。首版回到「正在识别」，到 720 ms 才恢复。本轮在异常帧淡化保留读数，540 ms 回到实时测量，首次出数仍在 420 ms。
- 衰减 30 dB 的木吉他 E2 在 240 ms 首次出数，480 ms 进入淡化状态，660 ms 显示弱信号并清掉读数。此测试测的是读数保留，拾音灵敏度需要通过真琴确认。
- 浏览器模拟输入三次短时断音，均观察到「到位 → 信号暂不稳定 → 到位」。持续静音清空实测读数。模拟 E3 可触发八度提示，从第 6 弦切到第 1 弦立即清空读数，停止调音释放输入轨道。构建和 28 项测试通过。

## 弱信号复验

0.1.0-dev.16 在输入侧加入 65 Hz 高通和 2200 Hz 低通，并按背景电平调整弱信号门限。基频候选仍须通过周期性检查，分析范围包含 D2 和偏低的 E2，避开 50／60 Hz 基频。

- 用上一轮相同的一秒窗口离线复测，新版对照在解码时加入对应截止频率的滤波。木吉他 E2 样本衰减 30 dB 后，首个实时读数均在 240 ms，最后一个实时读数由 420 ms 延至 900 ms。衰减 36 dB 时，旧版在测试窗口内无实时读数，新版有 7 帧。这里的衰减模拟低电平，笔记本实机拾音受麦克风和环境影响。
- 浏览器用模拟输入确认轻声 E2、E4 都可出数，白噪声与 60 Hz 样本清除实时读数，静音回到等待，停止后结束音轨。构建和 29 项测试通过。笔记本真琴输入待复验。
