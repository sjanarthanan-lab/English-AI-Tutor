import { useEffect, useRef } from 'react';
import type { VoiceState } from '../types';

interface VoiceWaveformProps {
  voiceState: VoiceState;
  getLevels: (barCount: number) => number[];
  barCount?: number;
}

export function VoiceWaveform({ voiceState, getLevels, barCount = 28 }: VoiceWaveformProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const getLevelsRef = useRef(getLevels);
  getLevelsRef.current = getLevels;

  const isActive = voiceState === 'listening' || voiceState === 'speaking';
  const isWaiting = voiceState === 'connecting' || voiceState === 'thinking' || voiceState === 'requesting_mic';

  useEffect(() => {
    let rafId = 0;
    let frame = 0;

    const tick = () => {
      frame += 1;
      const t = frame * 0.06;
      const levels = isActive ? getLevelsRef.current(barCount) : [];

      for (let i = 0; i < barCount; i++) {
        const el = barRefs.current[i];
        if (!el) continue;

        const centerWeight = 1 - Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2 + 1);
        let scaleY = 0.14;

        if (isActive) {
          const liveLevel = levels[i] ?? 0;
          const gentleRipple = Math.sin(t * 2.1 + i * 0.45) * 0.09 + 0.12;
          const boosted = Math.min(1, liveLevel * 2.6 + gentleRipple * 0.55);
          scaleY = 0.14 + boosted * (0.55 + centerWeight * 0.45);
        } else if (isWaiting) {
          const wave = (Math.sin(t * 1.8 - i * 0.35) + 1) / 2;
          scaleY = 0.14 + wave * 0.34 * (0.4 + centerWeight * 0.6);
        } else {
          scaleY = 0.12 + centerWeight * 0.06;
        }

        el.style.transform = `scaleY(${scaleY.toFixed(3)})`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isActive, isWaiting, barCount]);

  const barColor =
    voiceState === 'speaking'
      ? 'bg-brand'
      : voiceState === 'listening'
        ? 'bg-marigold-accent'
        : isWaiting
          ? 'bg-brand/45'
          : 'bg-line';

  return (
    <div
      className="flex h-16 w-full max-w-md items-center justify-center gap-1.5"
      aria-label={`Voice waveform ${voiceState}`}
      role="img"
    >
      {Array.from({ length: barCount }).map((_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className={`h-full w-1.5 rounded-full origin-center transition-colors duration-200 will-change-transform ${barColor}`}
          style={{ transform: 'scaleY(0.14)' }}
        />
      ))}
    </div>
  );
}
