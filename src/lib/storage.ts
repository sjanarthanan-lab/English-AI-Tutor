import type {
  BuddyVoice,
  ConversationMode,
  LearningProgress,
  PracticeSession,
  SessionAnalysisResult,
} from '../types';
import { STARTER_VOCABULARY } from '../data/seedVocabulary';

const STORAGE_KEY = 'speakbuddy_ai_progress_v1';

export function getDefaultProgress(): LearningProgress {
  return {
    sessions: [],
    vocabulary: STARTER_VOCABULARY,
    grammarTips: [],
    preferredVoice: 'Zephyr',
    parentNoticeAcknowledged: false,
  };
}

export function loadProgress(): LearningProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<LearningProgress>;
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      vocabulary:
        Array.isArray(parsed.vocabulary) && parsed.vocabulary.length > 0
          ? parsed.vocabulary
          : STARTER_VOCABULARY,
      grammarTips: Array.isArray(parsed.grammarTips) ? parsed.grammarTips : [],
      preferredVoice:
        parsed.preferredVoice && ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'].includes(parsed.preferredVoice)
          ? parsed.preferredVoice
          : 'Zephyr',
      parentNoticeAcknowledged: Boolean(parsed.parentNoticeAcknowledged),
    };
  } catch {
    return getDefaultProgress();
  }
}

export function saveProgress(progress: LearningProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function recordCompletedSession(
  current: LearningProgress,
  params: {
    mode: ConversationMode;
    durationSeconds: number;
    turnCount: number;
    analysis?: SessionAnalysisResult | null;
  }
): LearningProgress {
  const now = new Date();
  const dateISO = now.toISOString();
  const dateLabel = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const existingWords = new Set(current.vocabulary.map((w) => w.word.toLowerCase()));
  const addedWords = (params.analysis?.newWords || [])
    .filter((w) => w.word && !existingWords.has(w.word.toLowerCase()))
    .map((w, idx) => ({
      id: `conv-${now.getTime()}-${idx}`,
      word: w.word.toLowerCase(),
      meaning: w.meaning,
      example: w.example,
      source: 'conversation' as const,
      learnedAt: dateLabel,
    }));

  const addedTips = (params.analysis?.grammarTips || []).map((t, idx) => ({
    id: `tip-${now.getTime()}-${idx}`,
    said: t.said,
    better: t.better,
    tip: t.tip,
    sessionDate: dateLabel,
  }));

  const newSession: PracticeSession = {
    id: `sess-${now.getTime()}`,
    mode: params.mode,
    topic:
      params.analysis?.topic ||
      (params.mode === 'daily_challenge'
        ? 'Daily Challenge'
        : params.mode === 'story_time'
          ? 'Story Adventure'
          : 'Everyday English Chat'),
    summary:
      params.analysis?.summary ||
      'Nice work speaking out loud today! Every sentence helps grow your confidence.',
    durationSeconds: Math.max(10, Math.round(params.durationSeconds)),
    turnCount: params.turnCount,
    dateISO,
    newWordsCount: addedWords.length,
  };

  const next: LearningProgress = {
    ...current,
    sessions: [newSession, ...current.sessions].slice(0, 50),
    vocabulary: [...addedWords, ...current.vocabulary].slice(0, 120),
    grammarTips: [...addedTips, ...current.grammarTips].slice(0, 24),
  };

  saveProgress(next);
  return next;
}

export function updateVoicePreference(
  current: LearningProgress,
  voice: BuddyVoice
): LearningProgress {
  const next = { ...current, preferredVoice: voice };
  saveProgress(next);
  return next;
}

export function acknowledgeParentNotice(
  current: LearningProgress,
  value: boolean
): LearningProgress {
  const next = { ...current, parentNoticeAcknowledged: value };
  saveProgress(next);
  return next;
}

export function clearAllLocalProgress(): LearningProgress {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
  return getDefaultProgress();
}

export function getWeeklyMinutes(sessions: PracticeSession[]): Array<{ day: string; minutes: number }> {
  const today = new Date();
  const buckets: Array<{ key: string; day: string; minutes: number }> = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = d.toISOString().slice(0, 10);
    const day = d.toLocaleDateString('en-US', { weekday: 'short' });
    buckets.push({ key, day, minutes: 0 });
  }

  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const s of sessions) {
    const k = s.dateISO.slice(0, 10);
    const bucket = byKey.get(k);
    if (bucket) {
      bucket.minutes += Math.round((s.durationSeconds / 60) * 10) / 10;
    }
  }

  return buckets.map(({ day, minutes }) => ({ day, minutes: Math.round(minutes * 10) / 10 }));
}
