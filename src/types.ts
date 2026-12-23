export type AppTab = 'home' | 'talk' | 'practice' | 'learning';

export type ConversationMode = 'free_talk' | 'daily_challenge' | 'story_time';

export type BuddyVoice = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export type VoiceState =
  | 'idle'
  | 'requesting_mic'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'ended'
  | 'error';

export interface TranscriptMessage {
  id: string;
  role: 'child' | 'buddy';
  text: string;
  timestamp: number;
  streaming?: boolean;
}

export interface VocabularyWord {
  id: string;
  word: string;
  meaning: string;
  example: string;
  source: 'starter' | 'conversation';
  learnedAt: string;
}

export interface GrammarTip {
  id: string;
  said: string;
  better: string;
  tip: string;
  sessionDate: string;
}

export interface PracticeSession {
  id: string;
  mode: ConversationMode;
  topic: string;
  summary: string;
  durationSeconds: number;
  turnCount: number;
  dateISO: string;
  newWordsCount: number;
}

export interface LearningProgress {
  sessions: PracticeSession[];
  vocabulary: VocabularyWord[];
  grammarTips: GrammarTip[];
  preferredVoice: BuddyVoice;
  parentNoticeAcknowledged: boolean;
}

export interface HealthInfo {
  ok: boolean;
  geminiConfigured: boolean;
  sarvamConfigured: boolean;
  liveModel: string;
  activeSTT: 'sarvam' | 'gemini';
  activeTTS: 'sarvam' | 'gemini';
}

export interface SessionAnalysisResult {
  topic: string;
  summary: string;
  newWords: Array<{ word: string; meaning: string; example: string }>;
  grammarTips: Array<{ said: string; better: string; tip: string }>;
}

export const MODE_META: Record<
  ConversationMode,
  {
    id: ConversationMode;
    title: string;
    shortTitle: string;
    tagline: string;
    description: string;
    image: string;
    starters: string[];
  }
> = {
  free_talk: {
    id: 'free_talk',
    title: 'Free Talk',
    shortTitle: 'Free Talk',
    tagline: 'Treehouse chats',
    description:
      'Chat about favorite games, cute pets, yummy snacks, cartoons, or anything fun in your day!',
    image: '/src/assets/images/fantasy_mode_free_talk_1798042126561.jpg',
    starters: [
      'I want to talk about my favourite animal!',
      'Let us chat about yummy snacks.',
      'Do you like dragons or unicorns?',
    ],
  },
  daily_challenge: {
    id: 'daily_challenge',
    title: 'Daily Challenge',
    shortTitle: '5 Questions',
    tagline: '5 stepping stones',
    description:
      'Answer five fun questions in full sentences and cross the fairy brook to earn happy word tips!',
    image: '/src/assets/images/fantasy_mode_challenge_1798042130040.jpg',
    starters: [
      'I am ready for question one!',
      'Ask me a silly question first!',
      'Let us start the five questions.',
    ],
  },
  story_time: {
    id: 'story_time',
    title: 'Story Time',
    shortTitle: 'Story Time',
    tagline: 'Magic adventures',
    description:
      'Open our glowing storybook! SpeakBuddy starts a tale and you decide what happens next!',
    image: '/src/assets/images/fantasy_mode_story_1798042129582.jpg',
    starters: [
      'Let us make a story about a tiny dragon.',
      'Start a tale with a magic treehouse!',
      'Can a friendly fox find a rainbow key?',
    ],
  },
};
