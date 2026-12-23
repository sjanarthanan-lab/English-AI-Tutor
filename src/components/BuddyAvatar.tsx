import { useState } from 'react';
import { AudioLines } from 'lucide-react';
import type { VoiceState } from '../types';

const BUDDY_AVATAR_SRC = '/src/assets/images/fantasy_buddy_wizard_1798042127613.jpg';

interface BuddyAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  voiceState?: VoiceState;
  float?: boolean;
  alt?: string;
}

export function BuddyAvatar({
  size = 'md',
  voiceState = 'idle',
  float = false,
  alt = 'SpeakBuddy the friendly wizard owl wearing a starry violet hat and yellow headphones',
}: BuddyAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-12 w-12'
      : size === 'lg'
        ? 'h-44 w-44 sm:h-52 sm:w-52'
        : 'h-28 w-28 sm:h-36 sm:w-36';

  const isSpeaking = voiceState === 'speaking';
  const isListening = voiceState === 'listening';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${dims} ${
        float ? 'animate-float-gentle' : ''
      }`}
    >
      {isSpeaking && (
        <span
          aria-hidden="true"
          className="absolute inset-[-12%] rounded-full bg-brand/25 animate-buddy-breathe"
        />
      )}
      {isListening && (
        <span
          aria-hidden="true"
          className="absolute inset-[-12%] rounded-full bg-marigold-accent/25 animate-buddy-breathe"
        />
      )}
      <div
        className={`relative h-full w-full overflow-hidden rounded-full bg-brand-soft border-4 transition-colors duration-200 shadow-[0_8px_24px_rgba(99,71,217,0.18)] ${
          isSpeaking
            ? 'border-brand'
            : isListening
              ? 'border-marigold-accent'
              : 'border-white'
        }`}
      >
        {!imgFailed ? (
          <img
            src={BUDDY_AVATAR_SRC}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-brand-soft text-brand">
            <AudioLines className="h-10 w-10" strokeWidth={1.8} />
          </div>
        )}
      </div>
    </div>
  );
}
