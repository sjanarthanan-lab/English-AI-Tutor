import { useMemo, useState } from 'react';
import { ArrowRight, Search, Volume2 } from 'lucide-react';
import {
  MODE_META,
  type BuddyVoice,
  type ConversationMode,
  type VocabularyWord,
} from '../types';
import { playWavBase64 } from '../lib/audio';

interface PracticeViewProps {
  vocabulary: VocabularyWord[];
  preferredVoice: BuddyVoice;
  onStartMode: (mode: ConversationMode) => void;
}

type WordFilter = 'all' | 'conversation' | 'starter';

export function PracticeView({
  vocabulary,
  preferredVoice,
  onStartMode,
}: PracticeViewProps) {
  const [filter, setFilter] = useState<WordFilter>('all');
  const [query, setQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vocabulary.filter((item) => {
      if (filter !== 'all' && item.source !== filter) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q)
      );
    });
  }, [vocabulary, filter, query]);

  const chatWordCount = vocabulary.filter((w) => w.source === 'conversation').length;

  const handlePlayWord = async (item: VocabularyWord) => {
    if (playingId) return;
    setPlayingId(item.id);
    setAudioError(null);
    try {
      const textToRead = `${item.word}. ${item.example}`;
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToRead,
          voice: preferredVoice,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Could not play pronunciation right now.');
      }
      const audio = playWavBase64(data.audioBase64, data.mimeType || 'audio/wav');
      audio.onended = () => setPlayingId(null);
      audio.onerror = () => setPlayingId(null);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Audio playback unavailable.');
      setPlayingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Magic Words & Quests
        </h1>
        <p className="max-w-2xl text-sm font-medium leading-relaxed text-ink-muted sm:text-base">
          Hop into a fun speaking game or tap any word card to hear how it sounds out loud!
        </p>
      </div>

      {/* Guided Speaking Modes */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {(['daily_challenge', 'story_time'] as ConversationMode[]).map((modeId) => {
          const meta = MODE_META[modeId];
          return (
            <div
              key={modeId}
              className="card-storybook flex flex-col justify-between rounded-[2rem] border-2 border-line bg-surface p-6 sm:flex-row sm:items-center gap-6"
            >
              <div className="space-y-2">
                <p className="text-xs font-bold text-brand">{meta.tagline}</p>
                <h2 className="font-display text-2xl font-bold text-ink">{meta.title}</h2>
                <p className="text-sm font-medium leading-relaxed text-ink-muted">{meta.description}</p>
                <button
                  type="button"
                  onClick={() => onStartMode(modeId)}
                  className="btn-story-primary mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-all hover:bg-brand-hover"
                >
                  <span>Play {meta.shortTitle}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="h-32 w-full shrink-0 overflow-hidden rounded-2xl bg-surface-muted sm:h-36 sm:w-40">
                <img
                  src={meta.image}
                  alt={meta.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          );
        })}
      </section>

      {/* Vocabulary Builder */}
      <section className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-line pb-5 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              My Vocabulary Words
            </h2>
            <p className="mt-1 text-sm text-ink-muted tabular-nums">
              {vocabulary.length} words saved · {chatWordCount} learned from your chats
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'conversation', label: 'From chats' },
                  { id: 'starter', label: 'Starter' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    filter === tab.id
                      ? 'bg-brand text-white'
                      : 'text-ink-muted hover:text-ink hover:bg-surface-muted'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a word..."
                aria-label="Search vocabulary words"
                className="min-h-[40px] w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-sm text-ink sm:w-52"
              />
            </div>
          </div>
        </div>

        {audioError && (
          <p className="text-sm text-marigold" role="alert">
            {audioError}
          </p>
        )}

        {filteredWords.length === 0 ? (
          <div className="rounded-3xl border border-line bg-surface p-10 text-center space-y-3">
            <p className="font-display text-lg font-semibold text-ink">
              No matching words yet
            </p>
            <p className="text-sm text-ink-muted">
              {filter === 'conversation'
                ? 'Start a voice chat with SpeakBuddy and new English words will appear right here automatically.'
                : 'Try clearing your search to see all your saved words.'}
            </p>
            {filter === 'conversation' && (
              <button
                type="button"
                onClick={() => onStartMode('free_talk')}
                className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                <span>Start Talking</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredWords.map((item) => {
              const isPlaying = playingId === item.id;
              return (
                <article
                  key={item.id}
                  className="card-storybook flex flex-col justify-between rounded-[1.75rem] border-2 border-line bg-surface p-6 transition-all hover:-translate-y-0.5 hover:border-brand/45"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-ink-muted">
                          {item.source === 'conversation' ? 'From chat' : 'Starter'} · {item.learnedAt}
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-bold capitalize text-ink">
                          {item.word}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handlePlayWord(item)}
                        disabled={Boolean(playingId) && !isPlaying}
                        aria-label={`Listen to ${item.word}`}
                        className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors ${
                          isPlaying
                            ? 'bg-brand text-white'
                            : 'bg-brand-soft text-brand hover:bg-brand hover:text-white'
                        }`}
                      >
                        <Volume2 className="h-5 w-5" />
                      </button>
                    </div>
                    <p className="text-sm leading-relaxed text-ink">
                      {item.meaning}
                    </p>
                    <p className="text-sm italic leading-relaxed text-ink-muted">
                      &ldquo;{item.example}&rdquo;
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
