# SpeakBuddy AI

A voice-first AI English learning companion designed for children aged **8–14**. SpeakBuddy AI helps young learners build confidence speaking English through natural, real-time conversations, gentle grammar coaching, story co-creation, and vocabulary practice.

## Architecture

SpeakBuddy AI separates speech recognition, conversation intelligence, and speech synthesis into clean backend modules so credentials never reach the browser:

- **`server/prompts/speakBuddy.ts`** — Core SpeakBuddy AI tutor personality, child-safety guardrails, and mode-specific instructions (`free_talk`, `daily_challenge`, `story_time`).
- **`server/services/conversationAI.ts`** — Connects to **Gemini Live API (`gemini-4-live`)** for real-time bidirectional voice sessions, plus **Gemini Helium (`gemini-helium`)** via the Interactions API for typed fallback turns and post-session vocabulary/grammar analysis.
- **`server/services/speechRecognition.ts`** — Modular STT layer supporting **Sarvam AI (`saarika:v2.5`)** when `SARVAM_API_KEY` is configured, with automatic fallback to **Gemini Transcribe (`gemini-3.5-transcribe`)**.
- **`server/services/speechSynthesis.ts`** — Modular TTS layer supporting **Sarvam AI (`bulbul:v2`)** when `SARVAM_API_KEY` is configured, with automatic fallback to **Gemini TTS (`gemini-3.8-flash-lite-tts`)**.
- **`server.ts`** — Express HTTP server and WebSocket bridge (`/ws/live`) serving API routes (`/api/health`, `/api/chat`, `/api/stt`, `/api/tts`, `/api/learning/analyze`) alongside the Vite React frontend on port `3000`.

### Frontend Structure

- **`src/components/HomeView.tsx`** — Welcome screen, SpeakBuddy mascot, voice preview, 3 conversation modes, and learning progress snapshot.
- **`src/components/TalkView.tsx`** — Real-time voice studio with live microphone streaming (16 kHz PCM), gapless audio playback (24 kHz PCM), reactive audio waveform, barge-in interruption, live speech transcripts, starter prompts, and session summary wrap-up.
- **`src/components/PracticeView.tsx`** — Guided mode launchers and interactive Vocabulary Builder with search, filtering, and pronunciation playback.
- **`src/components/LearningView.tsx`** — Weekly speaking activity chart, recent conversation topics, gentle sentence tips, voice selector, and parent/guardian privacy notice with local data reset.
- **`src/lib/audio.ts`** & **`src/lib/storage.ts`** — PCM encoding/decoding utilities and privacy-first `localStorage` persistence (raw voice recordings are never saved).

## Environment Configuration

Create or configure the following variables via **Settings > Secrets** (or a local `.env` file based on `.env.example`):

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Server-side key for Gemini Live API (`gemini-4-live`), chat/analysis (`gemini-helium`), STT, and TTS. |
| `SARVAM_API_KEY` | Optional | Enables Sarvam AI Speech-to-Text (`saarika:v2.5`) and Text-to-Speech (`bulbul:v2`) on `/api/stt` and `/api/tts`. |
| `APP_URL` | Optional | Application host URL injected automatically by the runtime. |

## Installation & Execution

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
npm start
```

Type-check only:

```bash
npm run lint
```

## Child Safety & Privacy

- Explicit microphone permission is requested before live audio streaming begins.
- Raw voice recordings are streamed live and never stored permanently.
- Learning history, saved vocabulary, and sentence tips stay strictly in the browser's `localStorage` and can be cleared anytime from **My Learning**.
- No ads, public chat rooms, leaderboards, or personal-information prompts.
