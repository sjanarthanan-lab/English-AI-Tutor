import { useState } from 'react';
import { ArrowRight, Mic, ShieldCheck, Volume2 } from 'lucide-react';
import { BuddyAvatar } from './BuddyAvatar';
import { MODE_META, type ConversationMode, type LearningProgress } from '../types';
import { playWavBase64 } from '../lib/audio';

interface HomeViewProps {
  progress: LearningProgress;
  onStartMode: (mode: ConversationMode) => void;
  onOpenLearning: () => void;
}

const ORDERED_MODES: ConversationMode[] = ['free_talk', 'daily_challenge', 'story_time'];
const HERO_KINGDOM_SRC = '/src/assets/images/fantasy_hero_kingdom_1798042127526.jpg';

function TinyStar({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M12 2l2.6 6.8L22 11.4l-6.2 3.8L17.4 22 12 17.8 6.6 22l1.6-6.8L2 11.4l7.4-2.6L12 2z" />
    </svg>
  );
}

export function HomeView({ progress, onStartMode, onOpenLearning }: HomeViewProps) {
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [heroFailed, setHeroFailed] = useState(false);

  const totalSessions = progress.sessions.length;
  const totalMinutes = Math.round(
    progress.sessions.reduce((acc, s) => acc + s.durationSeconds / 60, 0)
  );
  const conversationWordsCount = progress.vocabulary.filter(
    (w) => w.source === 'conversation'
  ).length;
  const totalWordsCount = progress.vocabulary.length;

  const handleHearIntro = async () => {
    if (previewing) return;
    setPreviewing(true);
    setPreviewError(null);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: 'Hello friend! I am SpeakBuddy, your friendly AI magic owl! Ready to speak English together today?',
          voice: progress.preferredVoice,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string; error?: string };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Could not play voice sample right now.');
      }
      const audio = playWavBase64(data.audioBase64, data.mimeType || 'audio/wav');
      audio.onended = () => setPreviewing(false);
      audio.onerror = () => setPreviewing(false);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Voice preview unavailable.');
      setPreviewing(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      {/* Enchanted Cloud-Kingdom Hero Banner */}
      <section className="card-storybook relative overflow-hidden rounded-[2rem] border-2 border-line bg-surface">
        {!heroFailed && (
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <img
              src={HERO_KINGDOM_SRC}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="h-full w-full object-cover object-center opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#FFFBF2]/95 via-[#FFFBF2]/82 to-[#F0ECFF]/60" />
          </div>
        )}

        {/* Quiet ambient star accents */}
        <TinyStar className="pointer-events-none absolute right-10 top-6 h-5 w-5 text-marigold-accent/80 animate-twinkle" />
        <TinyStar className="pointer-events-none absolute left-[46%] bottom-6 h-4 w-4 text-brand/60 animate-twinkle" />

        <div className="relative grid grid-cols-1 items-center gap-8 p-7 sm:p-10 lg:grid-cols-12 lg:p-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="space-y-3">
              <p className="text-sm font-bold text-brand">
                Welcome to SpeakBuddy Kingdom · Ages 5–10
              </p>
              <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-6xl">
                Hello! Ready to speak English?
              </h1>
              <p className="max-w-xl text-base font-medium leading-relaxed text-ink-muted sm:text-lg">
                Come visit SpeakBuddy, your friendly AI magic owl! Talk out loud, answer fun quests, and create silly fairy-tale stories together.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => onStartMode('free_talk')}
                className="btn-story-primary inline-flex min-h-[58px] items-center gap-3 rounded-2xl bg-brand px-8 py-4 text-lg font-bold text-white transition-all hover:bg-brand-hover"
              >
                <Mic className="h-6 w-6" strokeWidth={2.4} />
                <span>Start Talking</span>
              </button>

              <button
                type="button"
                onClick={handleHearIntro}
                disabled={previewing}
                className="inline-flex min-h-[58px] items-center gap-2.5 rounded-2xl border-2 border-line bg-surface/95 px-6 py-4 text-base font-bold text-ink transition-all hover:border-marigold-accent hover:bg-marigold-soft disabled:opacity-60"
              >
                <Volume2 className="h-5 w-5 text-marigold" />
                <span>{previewing ? 'Playing voice...' : 'Hear SpeakBuddy'}</span>
              </button>
            </div>

            {previewError && (
              <p className="text-sm font-semibold text-marigold" role="alert">
                {previewError}
              </p>
            )}

            <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-meadow" />
              <span>Safe for kids · No ads · No voice recordings saved</span>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center text-center lg:col-span-5">
            <BuddyAvatar size="lg" float voiceState={previewing ? 'speaking' : 'idle'} />
            <h2 className="mt-5 font-display text-2xl font-bold text-ink">
              Meet SpeakBuddy
            </h2>
            <p className="mt-1.5 max-w-xs text-sm font-medium leading-relaxed text-ink-muted">
              Your patient AI owl buddy! Every sentence you try helps our magic story grow brighter.
            </p>
          </div>
        </div>
      </section>

      {/* Three Fantasy Adventure Modes */}
      <section className="space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-3xl font-bold tracking-tight text-ink">
            Pick your adventure
          </h2>
          <p className="text-base font-medium text-ink-muted">
            Tap any storybook door to start talking right away.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {ORDERED_MODES.map((modeId) => {
            const mode = MODE_META[modeId];
            const imgFailed = failedImages[modeId];
            const accentText =
              modeId === 'daily_challenge'
                ? 'text-marigold'
                : modeId === 'story_time'
                  ? 'text-brand'
                  : 'text-meadow';

            return (
              <button
                key={modeId}
                type="button"
                onClick={() => onStartMode(modeId)}
                className="card-storybook group flex flex-col overflow-hidden rounded-[2rem] border-2 border-line bg-surface text-left transition-all duration-200 hover:-translate-y-1 hover:border-brand/50"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-brand-soft">
                  {!imgFailed ? (
                    <img
                      src={mode.image}
                      alt={`${mode.title} fantasy storybook illustration`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [modeId]: true }))}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-brand-soft text-brand">
                      <Mic className="h-10 w-10" />
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <p className={`text-xs font-bold ${accentText}`}>
                    {mode.tagline}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-ink group-hover:text-brand transition-colors">
                    {mode.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm font-medium leading-relaxed text-ink-muted">
                    {mode.description}
                  </p>
                  <div className={`mt-5 inline-flex items-center gap-1.5 text-sm font-bold ${accentText}`}>
                    <span>Play {mode.title}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Simple Storybook Progress Strip */}
      <section className="card-storybook rounded-[2rem] border-2 border-line bg-surface p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-3 border-b border-line pb-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              My magic progress
            </h2>
            <p className="mt-0.5 text-sm font-medium text-ink-muted">
              Saved privately on this device. No grades or races—just fun practice!
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLearning}
            className="inline-flex min-h-[42px] items-center gap-1.5 self-start rounded-xl bg-brand-soft px-4 py-2 text-sm font-bold text-brand hover:bg-brand hover:text-white transition-colors sm:self-auto"
          >
            <span>Open My Learning</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-6 pt-6 sm:grid-cols-4">
          <div className="rounded-2xl bg-brand-soft/60 p-4">
            <p className="font-mono text-3xl font-semibold text-brand tabular-nums">
              {totalSessions}
            </p>
            <p className="mt-1 text-xs font-bold text-ink-muted">Chats completed</p>
          </div>
          <div className="rounded-2xl bg-marigold-soft/80 p-4">
            <p className="font-mono text-3xl font-semibold text-marigold tabular-nums">
              {totalMinutes} <span className="text-base">min</span>
            </p>
            <p className="mt-1 text-xs font-bold text-ink-muted">Time speaking</p>
          </div>
          <div className="rounded-2xl bg-meadow-soft/80 p-4">
            <p className="font-mono text-3xl font-semibold text-meadow tabular-nums">
              {conversationWordsCount > 0 ? conversationWordsCount : totalWordsCount}
            </p>
            <p className="mt-1 text-xs font-bold text-ink-muted">
              {conversationWordsCount > 0 ? 'Magic words earned' : 'Starter words ready'}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-muted p-4">
            <p className="font-mono text-3xl font-semibold text-ink tabular-nums">
              {progress.grammarTips.length}
            </p>
            <p className="mt-1 text-xs font-bold text-ink-muted">Friendly tips</p>
          </div>
        </div>
      </section>
    </div>
  );
}
