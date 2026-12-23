import { useState } from 'react';
import { CheckCircle2, Mic, ShieldCheck, Trash2 } from 'lucide-react';
import { getWeeklyMinutes } from '../lib/storage';
import {
  MODE_META,
  type BuddyVoice,
  type ConversationMode,
  type LearningProgress,
} from '../types';

interface LearningViewProps {
  progress: LearningProgress;
  onStartTalking: (mode?: ConversationMode) => void;
  onChangeVoice: (voice: BuddyVoice) => void;
  onToggleParentNotice: (ack: boolean) => void;
  onResetProgress: () => void;
}

const VOICES: Array<{ id: BuddyVoice; desc: string }> = [
  { id: 'Zephyr', desc: 'Warm and gentle' },
  { id: 'Kore', desc: 'Clear and steady' },
  { id: 'Puck', desc: 'Bright and playful' },
  { id: 'Charon', desc: 'Calm and relaxed' },
  { id: 'Fenrir', desc: 'Bold storyteller' },
];

export function LearningView({
  progress,
  onStartTalking,
  onChangeVoice,
  onToggleParentNotice,
  onResetProgress,
}: LearningViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const totalSessions = progress.sessions.length;
  const totalSeconds = progress.sessions.reduce((sum, s) => sum + s.durationSeconds, 0);
  const totalMinutes = Math.round(totalSeconds / 60);
  const learnedWords = progress.vocabulary.filter((w) => w.source === 'conversation').length;
  const weekly = getWeeklyMinutes(progress.sessions);
  const maxWeekly = Math.max(5, ...weekly.map((d) => d.minutes));

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            My Learning
          </h1>
          <p className="text-sm text-ink-muted sm:text-base">
            A calm look at your speaking habit, favourite topics, and parent privacy controls.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onStartTalking('free_talk')}
          className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover sm:self-auto"
        >
          <Mic className="h-4 w-4" />
          <span>New Conversation</span>
        </button>
      </div>

      {/* 4 Summary Metrics */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card-storybook rounded-[1.75rem] border-2 border-line bg-brand-soft/65 p-6">
          <p className="font-mono text-3xl font-semibold text-brand tabular-nums">
            {totalSessions}
          </p>
          <p className="mt-1 text-xs font-bold text-ink-muted">Speaking sessions</p>
        </div>
        <div className="card-storybook rounded-[1.75rem] border-2 border-line bg-marigold-soft/80 p-6">
          <p className="font-mono text-3xl font-semibold text-marigold tabular-nums">
            {totalMinutes} <span className="text-base">min</span>
          </p>
          <p className="mt-1 text-xs font-bold text-ink-muted">Total practice time</p>
        </div>
        <div className="card-storybook rounded-[1.75rem] border-2 border-line bg-meadow-soft/80 p-6">
          <p className="font-mono text-3xl font-semibold text-meadow tabular-nums">
            {learnedWords}
          </p>
          <p className="mt-1 text-xs font-bold text-ink-muted">New words from chats</p>
        </div>
        <div className="card-storybook rounded-[1.75rem] border-2 border-line bg-surface p-6">
          <p className="font-mono text-3xl font-semibold text-ink tabular-nums">
            {progress.grammarTips.length}
          </p>
          <p className="mt-1 text-xs font-bold text-ink-muted">Gentle sentence tips</p>
        </div>
      </section>

      {/* Weekly Activity Chart + Recent Topics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="card-storybook rounded-[2rem] border-2 border-line bg-surface p-6 sm:p-8 lg:col-span-7">
          <div className="mb-6 flex items-baseline justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">
                Weekly practice activity
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Minutes spoken over the past 7 days
              </p>
            </div>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {Math.round(weekly.reduce((a, b) => a + b.minutes, 0) * 10) / 10} min total
            </span>
          </div>

          <div
            className="grid h-48 grid-cols-7 items-end gap-3 pt-4"
            role="img"
            aria-label="Bar chart showing minutes practised each day this week"
          >
            {weekly.map((day) => {
              const heightPct = day.minutes > 0 ? Math.max(10, (day.minutes / maxWeekly) * 100) : 4;
              return (
                <div key={day.day} className="flex h-full flex-col items-center justify-end gap-2">
                  <span className="font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
                    {day.minutes > 0 ? day.minutes : '0'}
                  </span>
                  <div className="relative flex w-full flex-1 items-end justify-center">
                    <div
                      className={`w-full max-w-[38px] rounded-xl transition-all duration-300 ${
                        day.minutes > 0 ? 'bg-marigold-accent' : 'bg-surface-muted'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-ink-muted">{day.day}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card-storybook rounded-[2rem] border-2 border-line bg-surface p-6 sm:p-8 lg:col-span-5">
          <h2 className="font-display text-xl font-bold text-ink">
            Recent conversation topics
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Summaries saved locally after each finished session
          </p>

          {progress.sessions.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center text-center space-y-2">
              <p className="text-sm font-medium text-ink">No conversations yet</p>
              <p className="text-xs text-ink-muted max-w-xs">
                When you finish a chat with SpeakBuddy, its topic and speaking time appear here.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {progress.sessions.slice(0, 5).map((s) => (
                <li key={s.id} className="py-3.5">
                  <p className="font-semibold text-ink text-sm">{s.topic}</p>
                  <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    {MODE_META[s.mode].shortTitle} · {Math.max(1, Math.round(s.durationSeconds / 60))} min · {s.turnCount} turns ·{' '}
                    {new Date(s.dateISO).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Gentle Grammar Tips */}
      {progress.grammarTips.length > 0 && (
        <section className="card-storybook rounded-[2rem] border-2 border-line bg-surface p-6 sm:p-8 space-y-4">
          <div>
            <h2 className="font-display text-xl font-bold text-ink">
              Gentle sentence tips
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Friendly ways to polish sentences from your recent chats
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {progress.grammarTips.slice(0, 6).map((tip) => (
              <div
                key={tip.id}
                className="rounded-2xl border border-line bg-canvas p-4 space-y-1.5 text-sm"
              >
                <p className="text-xs text-ink-muted">{tip.sessionDate}</p>
                <p className="text-ink-muted">
                  You tried: <span className="line-through">{tip.said}</span>
                </p>
                <p className="font-semibold text-ink">Try saying: &ldquo;{tip.better}&rdquo;</p>
                <p className="text-xs text-ink-muted">{tip.tip}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Voice Settings & Parent Privacy Section */}
      <section className="card-storybook rounded-[2rem] border-2 border-line bg-surface p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand" />
          <div>
            <h2 className="font-display text-xl font-bold text-ink">
              Parent & Guardian Privacy Information
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-muted">
              SpeakBuddy AI is designed specifically for children aged 8–14. Conversations happen in private with an AI English tutor—there are no public chat rooms, no ads, no rankings, and no permanent storage of raw voice recordings. SpeakBuddy never asks for home addresses, school names, phone numbers, passwords, or exact locations.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 border-t border-line pt-6 lg:grid-cols-2">
          {/* Voice Selection */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold text-ink">
              Preferred SpeakBuddy voice
            </h3>
            <div className="flex flex-wrap gap-2">
              {VOICES.map((v) => {
                const active = progress.preferredVoice === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onChangeVoice(v.id)}
                    className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-line bg-canvas text-ink hover:border-brand/40'
                    }`}
                  >
                    {v.id} · {v.desc}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Consent & Data Reset */}
          <div className="space-y-4">
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-brand-soft/60 p-4">
              <input
                type="checkbox"
                checked={progress.parentNoticeAcknowledged}
                onChange={(e) => onToggleParentNotice(e.target.checked)}
                className="mt-1 h-4 w-4 rounded accent-brand"
              />
              <span className="text-sm text-ink">
                Parent or guardian note: I understand my child uses live microphone voice practice with an AI English tutor and that progress stays stored only on this browser.
                {progress.parentNoticeAcknowledged && (
                  <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-brand">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Acknowledged on this device
                  </span>
                )}
              </span>
            </label>

            <div className="flex items-center justify-between gap-4">
              <p className="text-xs text-ink-muted">
                All practice history and saved words stay strictly on this device.
              </p>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink-muted hover:border-marigold/40 hover:text-marigold"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Reset data</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[36px] rounded-lg px-3 text-xs font-semibold text-ink-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setConfirmClear(false);
                    }}
                    className="min-h-[36px] rounded-lg bg-marigold-accent px-3 text-xs font-semibold text-white hover:bg-marigold"
                  >
                    Confirm reset
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
