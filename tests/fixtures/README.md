# Known inputs for release checks

These original, small fixtures use the repository MIT license. The automated score tests also pack the MusicXML input into MXL and generate a Guitar Pro fixture from the original score via alphaTab.

| File | Use | Expected result |
| --- | --- | --- |
| [import-exercise.musicxml](import-exercise.musicxml) | Score player | One 4/4 bar with C4 on a quarter note and a dotted half rest. |
| [malformed.musicxml](malformed.musicxml) | Score player | Malformed score reports a readable error and the current score remains open. |
| [transpose.chordpro](transpose.chordpro) | Chord sheets | Move up two semitones, see D/F♯ on the first line, and keep both named sections and the lyrics. |
| [slide.tab.txt](slide.tab.txt) | TAB editor | With Drop D selected, detect two bars, open sixth string and 5→7 slide. Missing rhythm requires explicit confirmation. |
| Generated six-second PCM WAV | Slowdown and recording comparison | 440 Hz throughout the middle. At 0.75×, verify pitch stays 440 Hz, then use +2 semitones and expect about 494 Hz without a change to loop duration. |

Generate the WAV with Node.js 24 from the repository root. Pass a new output path.

```sh
node --experimental-strip-types scripts/make-qa-audio.mjs /tmp/guitar-assistant-qa.wav
```
