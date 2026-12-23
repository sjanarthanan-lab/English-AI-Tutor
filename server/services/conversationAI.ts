import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import {
  ANALYSIS_SYSTEM_INSTRUCTION,
  buildSystemInstruction,
  type ConversationMode,
} from '../prompts/speakBuddy.ts';

export const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

export const isGeminiConfigured = (): boolean => Boolean(process.env.GEMINI_API_KEY);

// Default shared client for Interactions API (gemini-helium)
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini Live API (gemini-4-live)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Audio / Speech models (gemini-3.5-transcribe, gemini-3.8-flash-lite-tts)
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const LIVE_MODEL = 'gemini-4-live';
export const CHAT_MODEL = 'gemini-helium';
export const ALLOWED_VOICES = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'] as const;
export type BuddyVoice = (typeof ALLOWED_VOICES)[number];

export interface TranscriptTurn {
  role: 'child' | 'buddy';
  text: string;
}

export interface AnalyzedWord {
  word: string;
  meaning: string;
  example: string;
}

export interface GrammarTip {
  said: string;
  better: string;
  tip: string;
}

export interface LearningAnalysis {
  topic: string;
  summary: string;
  newWords: AnalyzedWord[];
  grammarTips: GrammarTip[];
}

export interface LiveSessionHandlers {
  onAudio: (base64Data: string, mimeType: string) => void;
  onInputTranscript: (text: string, finished: boolean) => void;
  onOutputTranscript: (text: string, finished: boolean) => void;
  onInterrupted: () => void;
  onTurnComplete: () => void;
  onError: (err: Error) => void;
  onClose: (reason?: string) => void;
}

export async function createLiveTutorSession(
  mode: ConversationMode,
  voiceName: BuddyVoice,
  handlers: LiveSessionHandlers
) {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const safeVoice = ALLOWED_VOICES.includes(voiceName) ? voiceName : 'Zephyr';

  const session = await liveAi.live.connect({
    model: LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: safeVoice },
        },
      },
      systemInstruction: buildSystemInstruction(mode),
    },
    callbacks: {
      onmessage: (message: LiveServerMessage) => {
        const content = message.serverContent;
        if (!content) return;

        if (content.inputTranscription?.text) {
          handlers.onInputTranscript(
            content.inputTranscription.text,
            Boolean((content.inputTranscription as { finished?: boolean }).finished)
          );
        }

        if (content.outputTranscription?.text) {
          handlers.onOutputTranscript(
            content.outputTranscription.text,
            Boolean((content.outputTranscription as { finished?: boolean }).finished)
          );
        }

        for (const part of content.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            handlers.onAudio(
              part.inlineData.data,
              part.inlineData.mimeType || 'audio/pcm;rate=24000'
            );
          }
        }

        if (content.interrupted) {
          handlers.onInterrupted();
        }

        if (content.turnComplete) {
          handlers.onTurnComplete();
        }
      },
      onerror: (e: { message?: string; error?: unknown }) => {
        handlers.onError(new Error(e?.message || 'Live voice session encountered an error.'));
      },
      onclose: (e: { reason?: string }) => {
        handlers.onClose(e?.reason);
      },
    },
  });

  return session;
}

export async function generateTutorReply(
  mode: ConversationMode,
  history: TranscriptTurn[],
  userMessage: string
): Promise<string> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const recent = history.slice(-12);
  const inputSteps: Array<{
    type: 'user_input' | 'model_output';
    content: Array<{ type: 'text'; text: string }>;
  }> = [];

  for (const turn of recent) {
    if (!turn.text?.trim()) continue;
    inputSteps.push({
      type: turn.role === 'child' ? 'user_input' : 'model_output',
      content: [{ type: 'text', text: turn.text.trim() }],
    });
  }

  inputSteps.push({
    type: 'user_input',
    content: [{ type: 'text', text: userMessage.trim() }],
  });

  const interaction = await ai.interactions.create({
    model: CHAT_MODEL,
    system_instruction: buildSystemInstruction(mode),
    input: inputSteps,
    generation_config: {
      thinking_level: 'minimal',
    },
    store: false,
  });

  return interaction.output_text?.trim() || "That's interesting! Can you tell me a little more about that?";
}

export async function analyzeSessionTranscript(
  mode: ConversationMode,
  turns: TranscriptTurn[]
): Promise<LearningAnalysis> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const formattedTranscript = turns
    .slice(-30)
    .map((t) => `${t.role === 'child' ? 'Child' : 'SpeakBuddy'}: ${t.text}`)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: CHAT_MODEL,
    system_instruction: ANALYSIS_SYSTEM_INSTRUCTION,
    input: `Mode: ${mode.replace('_', ' ')}\n\nConversation Transcript:\n${formattedTranscript}`,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          topic: { type: 'string' },
          summary: { type: 'string' },
          newWords: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                word: { type: 'string' },
                meaning: { type: 'string' },
                example: { type: 'string' },
              },
              required: ['word', 'meaning', 'example'],
            },
          },
          grammarTips: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                said: { type: 'string' },
                better: { type: 'string' },
                tip: { type: 'string' },
              },
              required: ['said', 'better', 'tip'],
            },
          },
        },
        required: ['topic', 'summary', 'newWords', 'grammarTips'],
      },
    },
    store: false,
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as Partial<LearningAnalysis>;

  return {
    topic: typeof parsed.topic === 'string' && parsed.topic.trim() ? parsed.topic.trim() : 'English Practice',
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Great job practising your spoken English today! Every conversation helps build confidence.',
    newWords: Array.isArray(parsed.newWords)
      ? parsed.newWords
          .filter((w) => w && typeof w.word === 'string' && typeof w.meaning === 'string')
          .slice(0, 4)
          .map((w) => ({
            word: w.word.trim().toLowerCase(),
            meaning: w.meaning.trim(),
            example: typeof w.example === 'string' ? w.example.trim() : '',
          }))
      : [],
    grammarTips: Array.isArray(parsed.grammarTips)
      ? parsed.grammarTips
          .filter((g) => g && typeof g.said === 'string' && typeof g.better === 'string')
          .slice(0, 2)
          .map((g) => ({
            said: g.said.trim(),
            better: g.better.trim(),
            tip: typeof g.tip === 'string' ? g.tip.trim() : 'Try saying it this way next time.',
          }))
      : [],
  };
}
