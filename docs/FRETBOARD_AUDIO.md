# 互动指板音色来源

互动指板随站提供四套实录拨弦样本，均为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。页面从本站加载样本。

| 乐器 | 录音 | 处理前素材 |
| --- | --- | --- |
| 木吉他 | Meta Creative Audio 的钢弦木吉他 | [Meta Steel Guitar](https://github.com/facebookincubator/Meta-open-sound/tree/main/systems/instruments/meta-steel-guitar)，弦组内 Vel02、01 变体 |
| 电吉他 | Fender 电吉他经音箱处理的清音 | [FreePats FSBS Electric Guitar Clean #1](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html)，2026-08-07，桥拾音器小音色库 |
| 尤克里里 | Mateusz Dąbrowski 实录的 Flight Fireball tenor | [FreePats Ukulele](https://freepats.zenvoid.org/GuitarFamily/ukulele.html)，2026-08-11 |
| 贝斯 | Karoryfer Samples 的蓝色实心电贝斯，拨片弹奏 | [Black And Blue Basses](https://shop.karoryfer.com/pages/free-black-and-blue-basses)，babyblue 常规拨弦 |

从原库选取覆盖指板音域的单音。每个样本剪去前导静音，校准基频到 A4 = 440 Hz 的十二平均律，统一峰值至 −5 dBFS，尾部淡出，并编码为单声道 MP3。播放时选择当前乐器最接近的参考音，用播放速率对齐目标音高。低 G 尤克里里及贝斯低音等超出原样本音域的弦品由同一乐器最近的样本移调得到。

## 文件对应

| 本地文件 | 原样本 |
| --- | --- |
| `acoustic-E2.mp3` | `INSGuitarSteel_StringLowE_Vel02_E2_01.ogg` |
| `acoustic-A2.mp3` | `INSGuitarSteel_StringA_Vel02_A2_01.ogg` |
| `acoustic-D3.mp3` | `INSGuitarSteel_StringD_Vel02_D3_01.ogg` |
| `acoustic-G3.mp3` | `INSGuitarSteel_StringG_Vel02_G3_01.ogg` |
| `acoustic-C4.mp3` | `INSGuitarSteel_StringB_Vel02_C4_01.ogg` |
| `acoustic-G4.mp3` | `INSGuitarSteel_StringHighE_Vel02_G4_01.ogg` |
| `acoustic-C5.mp3` | `INSGuitarSteel_StringHighE_Vel02_C5_01.ogg` |
| `acoustic-G5.mp3` | `INSGuitarSteel_StringHighE_Vel02_G5_01.ogg` |
| `acoustic-C6.mp3` | `INSGuitarSteel_StringHighE_Vel02_C6_01.ogg` |
| `electric-C2.mp3` | `C2_s1_01.flac` |
| `electric-F2.mp3` | `F2_s1_01.flac` |
| `electric-A2.mp3` | `A2_s2_01.flac` |
| `electric-E3.mp3` | `E3_s3_01.flac` |
| `electric-G3.mp3` | `G3_s4_01.flac` |
| `electric-B3.mp3` | `B3_s5_01.flac` |
| `electric-E4.mp3` | `E4_s6_01.flac` |
| `electric-G4.mp3` | `G4_s6_01.flac` |
| `electric-B4.mp3` | `B4_s6_01.flac` |
| `electric-D5.mp3` | `D5_s6_01.flac` |
| `electric-Gs5.mp3` | `G#5_s6_03.flac` |
| `electric-Cs6.mp3` | `C#6_s6_01.flac` |
| `ukulele-C4.mp3` | `C4.flac` |
| `ukulele-D4.mp3` | `D4.flac` |
| `ukulele-G4.mp3` | `G4.flac` |
| `ukulele-B4.mp3` | `B4.flac` |
| `ukulele-Ds5.mp3` | `D#5.flac` |
| `ukulele-G5.mp3` | `G5.flac` |
| `ukulele-C6.mp3` | `C6.flac` |
| `bass-B1.mp3` | `babyblue_b1_f_rr1.wav` |
| `bass-E2.mp3` | `babyblue_e2_f_rr1.wav` |
| `bass-A2.mp3` | `babyblue_a2_f_rr1.wav` |
| `bass-D3.mp3` | `babyblue_d3_f_rr1.wav` |
| `bass-G3.mp3` | `babyblue_g3_f_rr1.wav` |
| `bass-C4.mp3` | `babyblue_c4_f_rr1.wav` |
| `bass-D4.mp3` | `babyblue_d4_f_rr1.wav` |
