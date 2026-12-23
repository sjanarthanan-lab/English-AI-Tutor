import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_VOICES,
  analyzeSessionTranscript,
  createLiveTutorSession,
  generateTutorReply,
  isGeminiConfigured,
  LIVE_MODEL,
  type BuddyVoice,
  type TranscriptTurn,
} from './server/services/conversationAI.ts';
import {
  isSarvamConfigured,
  transcribeAudio,
  type STTProvider,
} from './server/services/speechRecognition.ts';
import { synthesizeSpeech, type TTSProvider } from './server/services/speechSynthesis.ts';
import { MODE_GREETING_TRIGGERS, type ConversationMode } from './server/prompts/speakBuddy.ts';

const PORT = Number(process.env.PORT) || 3000;
const VALID_MODES: ConversationMode[] = ['free_talk', 'daily_challenge', 'story_time'];

function normalizeMode(raw: unknown): ConversationMode {
  return VALID_MODES.includes(raw as ConversationMode) ? (raw as ConversationMode) : 'free_talk';
}

function normalizeVoice(raw: unknown): BuddyVoice {
  return ALLOWED_VOICES.includes(raw as BuddyVoice) ? (raw as BuddyVoice) : 'Zephyr';
}

function mapApiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : 'Something went wrong.';
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(rawMessage)) {
    return {
      status: 503,
      message: 'Voice service credentials need attention. Please check Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'SpeakBuddy is a little busy right now. Please wait a moment and try again.',
    };
  }
  if (/not configured/i.test(rawMessage)) {
    return {
      status: 503,
      message: 'Gemini API is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return { status: 500, message: rawMessage };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Lightweight security headers (keep iframe preview compatibility)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Service capability status (no secrets returned)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      sarvamConfigured: isSarvamConfigured(),
      liveModel: LIVE_MODEL,
      activeSTT: isSarvamConfigured() ? 'sarvam' : 'gemini',
      activeTTS: isSarvamConfigured() ? 'sarvam' : 'gemini',
    });
  });

  // Text-based conversation fallback turn
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const mode = normalizeMode(req.body?.mode);
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];

      if (!message || message.length > 800) {
        res.status(400).json({ error: 'Please share a short message between 1 and 800 characters.' });
        return;
      }

      const history: TranscriptTurn[] = rawHistory
        .filter(
          (item: unknown): item is TranscriptTurn =>
            Boolean(item) &&
            typeof (item as TranscriptTurn).text === 'string' &&
            ((item as TranscriptTurn).role === 'child' || (item as TranscriptTurn).role === 'buddy')
        )
        .slice(-16);

      const reply = await generateTutorReply(mode, history, message);
      res.json({ reply });
    } catch (err) {
      const mapped = mapApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Speech-to-Text endpoint (Sarvam AI when configured, otherwise Gemini Transcribe)
  app.post('/api/stt', async (req: Request, res: Response) => {
    try {
      const audioBase64 = typeof req.body?.audio === 'string' ? req.body.audio : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
      const preferred: STTProvider = req.body?.provider === 'gemini' ? 'gemini' : 'sarvam';

      if (!audioBase64 || audioBase64.length > 8_000_000) {
        res.status(400).json({ error: 'Valid audio clip data is required.' });
        return;
      }

      const result = await transcribeAudio(audioBase64, mimeType, preferred);
      res.json(result);
    } catch (err) {
      const mapped = mapApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Text-to-Speech endpoint (for vocabulary pronunciation and fallback playback)
  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const voice = normalizeVoice(req.body?.voice);
      const preferred: TTSProvider = req.body?.provider === 'sarvam' ? 'sarvam' : 'gemini';

      if (!text || text.length > 1200) {
        res.status(400).json({ error: 'Please provide text up to 1,200 characters to read aloud.' });
        return;
      }

      const result = await synthesizeSpeech(text, voice, preferred);
      res.json(result);
    } catch (err) {
      const mapped = mapApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Post-session learning summary, vocabulary extraction, and gentle grammar tips
  app.post('/api/learning/analyze', async (req: Request, res: Response) => {
    try {
      const mode = normalizeMode(req.body?.mode);
      const rawTurns = Array.isArray(req.body?.transcript) ? req.body.transcript : [];

      const turns: TranscriptTurn[] = rawTurns
        .filter(
          (item: unknown): item is TranscriptTurn =>
            Boolean(item) &&
            typeof (item as TranscriptTurn).text === 'string' &&
            (item as TranscriptTurn).text.trim().length > 0 &&
            ((item as TranscriptTurn).role === 'child' || (item as TranscriptTurn).role === 'buddy')
        )
        .slice(-30);

      if (turns.length === 0) {
        res.status(400).json({ error: 'No conversation turns provided to analyze.' });
        return;
      }

      const analysis = await analyzeSessionTranscript(mode, turns);
      res.json(analysis);
    } catch (err) {
      const mapped = mapApiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Create HTTP server so we can attach both Express and WebSocketServer on port 3000
  const server = http.createServer(app);

  // Real-time Live API WebSocket bridge (/ws/live)
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const reqUrl = new URL(req.url || '/ws/live', `http://${req.headers.host || 'localhost'}`);
    const mode = normalizeMode(reqUrl.searchParams.get('mode'));
    const voice = normalizeVoice(reqUrl.searchParams.get('voice'));
    const autoGreet = reqUrl.searchParams.get('greet') !== '0';

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!isGeminiConfigured()) {
      safeSend({
        type: 'error',
        code: 'MISSING_API_KEY',
        message: 'Gemini Live API is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets.',
      });
      clientWs.close(1011, 'GEMINI_API_KEY missing');
      return;
    }

    let closed = false;
    let session: Awaited<ReturnType<typeof createLiveTutorSession>> | null = null;
    const closeSession = () => {
      if (closed) return;
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore teardown errors
      }
      session = null;
    };

    safeSend({ type: 'status', status: 'connecting' });

    try {
      session = await createLiveTutorSession(mode, voice, {
        onAudio: (data, mimeType) => {
          safeSend({ type: 'audio', data, mimeType });
        },
        onInputTranscript: (text, finished) => {
          safeSend({ type: 'inputTranscript', text, finished });
        },
        onOutputTranscript: (text, finished) => {
          safeSend({ type: 'outputTranscript', text, finished });
        },
        onInterrupted: () => {
          safeSend({ type: 'interrupted' });
        },
        onTurnComplete: () => {
          safeSend({ type: 'turnComplete' });
        },
        onError: (err) => {
          const mapped = mapApiError(err);
          safeSend({ type: 'error', message: mapped.message });
        },
        onClose: (reason) => {
          if (!closed) {
            closed = true;
            safeSend({ type: 'sessionClosed', reason: reason || 'Conversation ended' });
          }
        },
      });

      if (closed || clientWs.readyState !== WebSocket.OPEN) {
        closeSession();
        return;
      }

      safeSend({ type: 'ready', mode, voice, model: LIVE_MODEL });

      // Prompt SpeakBuddy to greet the child naturally on session start
      if (autoGreet && session) {
        session.sendRealtimeInput({
          text: MODE_GREETING_TRIGGERS[mode],
        });
      }
    } catch (err) {
      const mapped = mapApiError(err);
      safeSend({ type: 'error', message: mapped.message });
      clientWs.close(1011, 'Failed to connect live session');
      return;
    }

    clientWs.on('message', (raw) => {
      if (closed || !session) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
        };

        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length < 400_000) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string') {
          const clean = msg.text.trim().slice(0, 600);
          if (clean) {
            session.sendRealtimeInput({ text: clean });
          }
        } else if (msg.type === 'end') {
          closeSession();
          clientWs.close(1000, 'Ended by user');
        }
      } catch {
        // Ignore malformed frames
      }
    });

    clientWs.on('close', () => {
      closeSession();
    });

    clientWs.on('error', () => {
      closeSession();
    });
  });

  // Frontend serving: Vite middleware in dev, dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const assetsDir = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(assetsDir)) {
      app.use('/src/assets', express.static(assetsDir));
    }
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SpeakBuddy AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SpeakBuddy AI server:', err);
  process.exit(1);
});
