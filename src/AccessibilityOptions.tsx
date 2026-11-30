import { useRef, useState } from 'react';
import type { SiteCopy } from './siteCopy';

interface AccessibilityOptionsProps {
  copy: SiteCopy['accessibility'];
  cueSrc: string;
  reducedMotion: boolean;
  onReducedMotionChange: (reduced: boolean) => void;
}

export function AccessibilityOptions({ copy, cueSrc, reducedMotion, onReducedMotionChange }: AccessibilityOptionsProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cueFailed, setCueFailed] = useState(false);

  function changeSound(enabled: boolean) {
    setSoundEnabled(enabled);
    if (!enabled) {
      audio.current?.pause();
      setCueFailed(false);
    }
  }

  async function previewSound() {
    const cue = audio.current;
    if (!cue || !soundEnabled) return;

    setCueFailed(false);
    try {
      cue.currentTime = 0;
      await cue.play();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setCueFailed(true);
    }
  }

  return (
    <fieldset className="accessibility-options">
      <legend>{copy.heading}</legend>
      <label className="option-label">
        <input
          type="checkbox"
          checked={reducedMotion}
          onChange={(event) => onReducedMotionChange(event.currentTarget.checked)}
        />
        {copy.motion}
      </label>
      <label className="option-label">
        <input
          type="checkbox"
          checked={soundEnabled}
          onChange={(event) => changeSound(event.currentTarget.checked)}
        />
        {copy.sound}
      </label>
      <button className="cue-button" type="button" disabled={!soundEnabled} onClick={() => void previewSound()}>
        {copy.previewSound}
      </button>
      <audio ref={audio} preload="none" src={cueSrc} />
      <span className="cue-feedback" aria-live="polite">{cueFailed ? copy.audioError : ''}</span>
    </fieldset>
  );
}
