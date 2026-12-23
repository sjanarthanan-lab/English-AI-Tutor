import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Hand,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import { BuddyAvatar } from './BuddyAvatar';
import { VoiceWaveform } from './VoiceWaveform';
import {
  float32ToBase64Pcm16,
  PcmPlaybackQueue,
  playWavBase64,
} from '../lib/audio';
import {
  MODE_META,
  type BuddyVoice,
  type ConversationMode,
  type HealthInfo,
  type SessionAnalysisResult,
  type TranscriptMessage,
  type VoiceState,
} from '../types';

interface TalkViewProps {
  mode: ConversationMode;
  onChangeMode: (mode: ConversationMode) => void;
  preferredVoice: BuddyVoice;
  onChangeVoice: (voice: BuddyVoice) => void;
  health: HealthInfo | null;
  onSessionCompleted: (payload: {
    mode: ConversationMode;
    durationSeconds: number;
    turnCount: number;
    analysis: SessionAnalysisResult | null;
  }) => void;
  onOpenLearning: () => void;
}

const VOICE_OPTIONS: Array<{ id: BuddyVoice; label: string }> = [
  { id: 'Zephyr', label: 'Zephyr (Warm)' },
  { id: 'Kore', label: 'Kore (Clear)' },
  { id: 'Puck', label: 'Puck (Lively)' },
  { id: 'Charon', label: 'Charon (Calm)' },
  { id: 'Fenrir', label: 'Fenrir (Bold)' },
];

const MODE_ORDER: ConversationMode[] = ['free_talk', 'daily_challenge', 'story_time'];

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getStateLabel(state: VoiceState, muted: boolean): string {
  switch (state) {
    case 'requesting_mic':
      return 'Asking for microphone permission...';
    case 'connecting':
      return 'Connecting to SpeakBuddy...';
    case 'listening':
      return muted ? 'Microphone paused · Tap to speak' : 'Listening to you...';
    case 'thinking':
      return 'Thinking...';
    case 'speaking':
      return 'SpeakBuddy is speaking · Tap to interrupt';
    case 'ended':
      return 'Great conversation!';
    case 'error':
      return 'Voice connection needs attention';
    default:
      return 'Tap Start to begin talking';
  }
}

export function TalkView({
  mode,
  onChangeMode,
  preferredVoice,
  onChangeVoice,
  health,
  onSessionCompleted,
  onOpenLearning,
}: TalkViewProps) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [muted, setMuted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [draftText, setDraftText] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [sessionSummary, setSessionSummary] = useState<SessionAnalysisResult | null>(null);
  const [pronouncingWord, setPronouncingWord] = useState<string | null>(null);

  // Refs for callbacks to avoid stale closures inside onaudioprocess & WebSocket handlers
  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const inputFreqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const playbackRef = useRef<PcmPlaybackQueue | null>(null);
  const mutedRef = useRef(false);
  const voiceStateRef = useRef<VoiceState>('idle');
  const sessionStartRef = useRef<number | null>(null);
  const messagesRef = useRef<TranscriptMessage[]>([]);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const activeModeRef = useRef<ConversationMode>(mode);
  const micDeniedRef = useRef(false);

  mutedRef.current = muted;
  voiceStateRef.current = voiceState;
  messagesRef.current = messages;
  activeModeRef.current = mode;

  // Scroll transcript softly to the newest turn
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages]);

  // Live session timer
  useEffect(() => {
    const isLive =
      voiceState === 'connecting' ||
      voiceState === 'listening' ||
      voiceState === 'thinking' ||
      voiceState === 'speaking';
    if (!isLive) return;

    const timer = window.setInterval(() => {
      if (sessionStartRef.current) {
        setElapsedSeconds(Math.floor((Date.now() - sessionStartRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [voiceState]);

  const cleanupMediaAndSocket = useCallback(() => {
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'end' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
        processorRef.current.onaudioprocess = null;
      } catch {
        // Ignore disconnect errors
      }
      processorRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      sourceNodeRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    inputAnalyserRef.current = null;
    inputFreqDataRef.current = null;

    playbackRef.current?.stopAll();
  }, []);

  // Ensure mic & socket are fully released when leaving TalkView
  useEffect(() => {
    return () => {
      cleanupMediaAndSocket();
      playbackRef.current?.dispose();
      playbackRef.current = null;
    };
  }, [cleanupMediaAndSocket]);

  const appendTranscriptChunk = useCallback(
    (role: 'child' | 'buddy', text: string, finished: boolean) => {
      if (!text) return;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === role && last.streaming) {
          const next = [...prev];
          next[next.length - 1] = {
            ...last,
            text: `${last.text}${text}`,
            streaming: !finished,
          };
          return next;
        }
        return [
          ...prev,
          {
            id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role,
            text,
            timestamp: Date.now(),
            streaming: !finished,
          },
        ];
      });
    },
    []
  );

  const finalizeStreamingRole = useCallback((role?: 'child' | 'buddy') => {
    setMessages((prev) =>
      prev.map((m) =>
        m.streaming && (!role || m.role === role) ? { ...m, streaming: false } : m
      )
    );
  }, []);

  const getWaveformLevels = useCallback((barCount: number): number[] => {
    if (voiceStateRef.current === 'speaking' && playbackRef.current) {
      return playbackRef.current.getFrequencyLevels(barCount);
    }
    if (
      voiceStateRef.current === 'listening' &&
      !mutedRef.current &&
      inputAnalyserRef.current &&
      inputFreqDataRef.current
    ) {
      const analyser = inputAnalyserRef.current;
      const arr = inputFreqDataRef.current;
      analyser.getByteFrequencyData(arr);
      const step = Math.max(1, Math.floor(arr.length / barCount));
      const levels: number[] = [];
      for (let i = 0; i < barCount; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) {
          sum += arr[Math.min(arr.length - 1, i * step + j)];
        }
        levels.push(sum / (step * 255));
      }
      return levels;
    }
    return new Array(barCount).fill(0);
  }, []);

  const startLiveSession = useCallback(
    async (targetMode: ConversationMode = mode, targetVoice: BuddyVoice = preferredVoice) => {
      cleanupMediaAndSocket();
      setErrorMessage(null);
      setSessionSummary(null);
      setMessages([]);
      setElapsedSeconds(0);
      setMuted(false);
      micDeniedRef.current = false;

      if (!navigator.mediaDevices?.getUserMedia) {
        setVoiceState('error');
        setErrorMessage(
          'Your browser does not support microphone access here. You can still type to chat with SpeakBuddy below!'
        );
        return;
      }

      if (!playbackRef.current) {
        playbackRef.current = new PcmPlaybackQueue((speaking) => {
          if (speaking) {
            setVoiceState('speaking');
          } else if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            setVoiceState('listening');
          }
        });
      }
      playbackRef.current.unlock();

      setVoiceState('requesting_mic');

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        micDeniedRef.current = true;
        setVoiceState('error');
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMessage(
            'Microphone permission was turned off. Please allow microphone access in your browser bar and tap Start Talking again.'
          );
        } else {
          setErrorMessage(
            'We could not find a working microphone on this device. You can plug in a headset or type below to practise.'
          );
        }
        return;
      }

      mediaStreamRef.current = stream;
      setVoiceState('connecting');

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      if (inputCtx.state === 'suspended') {
        void inputCtx.resume();
      }

      const source = inputCtx.createMediaStreamSource(stream);
      sourceNodeRef.current = source;

      const analyser = inputCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.7;
      inputAnalyserRef.current = analyser;
      inputFreqDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      source.connect(analyser);

      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      source.connect(processor);
      processor.connect(inputCtx.destination);

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/live?mode=${encodeURIComponent(targetMode)}&voice=${encodeURIComponent(targetVoice)}&greet=1`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            data?: string;
            text?: string;
            finished?: boolean;
            message?: string;
            reason?: string;
          };

          if (msg.type === 'ready') {
            sessionStartRef.current = Date.now();
            setVoiceState('listening');
          } else if (msg.type === 'audio' && msg.data) {
            finalizeStreamingRole('child');
            playbackRef.current?.enqueue(msg.data);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscriptChunk('child', msg.text, Boolean(msg.finished));
          } else if (msg.type === 'outputTranscript' && msg.text) {
            finalizeStreamingRole('child');
            appendTranscriptChunk('buddy', msg.text, Boolean(msg.finished));
          } else if (msg.type === 'interrupted') {
            playbackRef.current?.stopAll();
            finalizeStreamingRole('buddy');
            setVoiceState('listening');
          } else if (msg.type === 'turnComplete') {
            finalizeStreamingRole('buddy');
            if (!playbackRef.current?.isPlaying()) {
              setVoiceState('listening');
            }
          } else if (msg.type === 'error') {
            setErrorMessage(msg.message || 'Voice service is temporarily unavailable.');
            setVoiceState('error');
            cleanupMediaAndSocket();
          } else if (msg.type === 'sessionClosed') {
            if (voiceStateRef.current !== 'ended' && voiceStateRef.current !== 'error') {
              setVoiceState('idle');
            }
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        setErrorMessage('Could not reach the SpeakBuddy live voice service. Please try again.');
        setVoiceState('error');
        cleanupMediaAndSocket();
      };

      ws.onclose = () => {
        if (voiceStateRef.current === 'connecting') {
          setVoiceState('error');
          setErrorMessage((prev) => prev || 'Connection closed before SpeakBuddy could answer.');
        }
      };

      processor.onaudioprocess = (e) => {
        if (
          mutedRef.current ||
          !wsRef.current ||
          wsRef.current.readyState !== WebSocket.OPEN
        ) {
          return;
        }
        const float32 = e.inputBuffer.getChannelData(0);
        const base64 = float32ToBase64Pcm16(float32, inputCtx.sampleRate);
        wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
      };
    },
    [
      appendTranscriptChunk,
      cleanupMediaAndSocket,
      finalizeStreamingRole,
      mode,
      preferredVoice,
    ]
  );

  const handleInterrupt = () => {
    playbackRef.current?.stopAll();
    finalizeStreamingRole('buddy');
    setMuted(false);
    setVoiceState('listening');
  };

  const handleToggleMute = () => {
    if (voiceState === 'speaking') {
      handleInterrupt();
      return;
    }
    setMuted((prev) => !prev);
  };

  const handleEndSession = async () => {
    const duration = sessionStartRef.current
      ? Math.max(10, Math.floor((Date.now() - sessionStartRef.current) / 1000))
      : elapsedSeconds;
    const finalTranscript = messagesRef.current.map((m) => ({
      role: m.role,
      text: m.text.trim(),
    })).filter((m) => m.text.length > 0);

    cleanupMediaAndSocket();
    sessionStartRef.current = null;
    setVoiceState('ended');

    if (finalTranscript.length === 0) {
      return;
    }

    setAnalyzing(true);
    let analysis: SessionAnalysisResult | null = null;
    try {
      const res = await fetch('/api/learning/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeModeRef.current,
          transcript: finalTranscript,
        }),
      });
      if (res.ok) {
        analysis = (await res.json()) as SessionAnalysisResult;
      }
    } catch {
      analysis = null;
    } finally {
      setAnalyzing(false);
    }

    setSessionSummary(analysis);
    onSessionCompleted({
      mode: activeModeRef.current,
      durationSeconds: duration,
      turnCount: finalTranscript.filter((t) => t.role === 'child').length || 1,
      analysis,
    });
  };

  const handleModeSwitch = (nextMode: ConversationMode) => {
    if (nextMode === mode) return;
    onChangeMode(nextMode);
    if (
      voiceState === 'listening' ||
      voiceState === 'speaking' ||
      voiceState === 'connecting' ||
      voiceState === 'thinking'
    ) {
      void startLiveSession(nextMode, preferredVoice);
    } else {
      setSessionSummary(null);
      setMessages([]);
      setVoiceState('idle');
      setErrorMessage(null);
    }
  };

  const handleVoiceSwitch = (nextVoice: BuddyVoice) => {
    onChangeVoice(nextVoice);
    if (voiceState === 'listening' || voiceState === 'speaking') {
      void startLiveSession(mode, nextVoice);
    }
  };

  const handleSendText = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sendingText) return;
    setDraftText('');
    setErrorMessage(null);

    // If a live WebSocket session is open, inject right into gemini-4-live!
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      playbackRef.current?.stopAll();
      finalizeStreamingRole();
      setMessages((prev) => [
        ...prev,
        {
          id: `child-${Date.now()}`,
          role: 'child',
          text: clean,
          timestamp: Date.now(),
        },
      ]);
      setVoiceState('thinking');
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      return;
    }

    // Otherwise run turn-based Gemini chat + TTS so kids without a mic can still practice
    setSendingText(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `child-${Date.now()}`,
        role: 'child',
        text: clean,
        timestamp: Date.now(),
      },
    ]);
    setVoiceState('thinking');

    try {
      const chatRes = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          message: clean,
          history: messagesRef.current.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const chatData = (await chatRes.json()) as { reply?: string; error?: string };
      if (!chatRes.ok || !chatData.reply) {
        throw new Error(chatData.error || 'Could not reach SpeakBuddy.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `buddy-${Date.now()}`,
          role: 'buddy',
          text: chatData.reply!,
          timestamp: Date.now(),
        },
      ]);

      // Synthesize natural voice reply via backend TTS
      const ttsRes = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: chatData.reply,
          voice: preferredVoice,
        }),
      });
      const ttsData = (await ttsRes.json()) as { audioBase64?: string; mimeType?: string };
      if (ttsRes.ok && ttsData.audioBase64) {
        setVoiceState('speaking');
        const audio = playWavBase64(ttsData.audioBase64, ttsData.mimeType || 'audio/wav');
        audio.onended = () => setVoiceState('idle');
        audio.onerror = () => setVoiceState('idle');
      } else {
        setVoiceState('idle');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Something went wrong.');
      setVoiceState('error');
    } finally {
      setSendingText(false);
    }
  };

  const handlePronounce = async (word: string) => {
    if (pronouncingWord) return;
    setPronouncingWord(word);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: word, voice: preferredVoice }),
      });
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (res.ok && data.audioBase64) {
        const audio = playWavBase64(data.audioBase64, data.mimeType || 'audio/wav');
        audio.onended = () => setPronouncingWord(null);
        audio.onerror = () => setPronouncingWord(null);
      } else {
        setPronouncingWord(null);
      }
    } catch {
      setPronouncingWord(null);
    }
  };

  const isLiveSession =
    voiceState === 'requesting_mic' ||
    voiceState === 'connecting' ||
    voiceState === 'listening' ||
    voiceState === 'thinking' ||
    voiceState === 'speaking';

  const currentModeMeta = MODE_META[mode];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Mode selector & voice controls bar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div
          role="tablist"
          aria-label="Conversation mode"
          className="inline-flex w-full sm:w-auto items-center gap-1 rounded-2xl border border-line bg-surface p-1"
        >
          {MODE_ORDER.map((modeId) => {
            const active = mode === modeId;
            return (
              <button
                key={modeId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeSwitch(modeId)}
                className={`flex-1 sm:flex-none min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-brand text-white'
                    : 'text-ink-muted hover:text-ink hover:bg-surface-muted'
                }`}
              >
                {MODE_META[modeId].shortTitle}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            <span className="whitespace-nowrap">Voice</span>
            <select
              value={preferredVoice}
              onChange={(e) => handleVoiceSwitch(e.target.value as BuddyVoice)}
              className="min-h-[40px] rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>

          {isLiveSession && (
            <span className="font-mono text-sm text-ink-muted tabular-nums whitespace-nowrap">
              {formatTimer(elapsedSeconds)}
            </span>
          )}
        </div>
      </div>

      {/* Main 2-column Voice Stage + Transcript */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left: Primary Voice Studio */}
        <section className="card-storybook flex flex-col items-center justify-between rounded-[2rem] border-2 border-line bg-surface p-6 text-center sm:p-10 lg:col-span-6">
          <div className="space-y-1">
            <p className="text-xs font-bold text-brand">
              {currentModeMeta.title} · {currentModeMeta.tagline}
            </p>
            <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
              {getStateLabel(voiceState, muted)}
            </h1>
          </div>

          <div className="my-8 flex flex-col items-center gap-6">
            <BuddyAvatar size="lg" float={voiceState === 'idle' || voiceState === 'speaking'} voiceState={voiceState} />
            <VoiceWaveform voiceState={voiceState} getLevels={getWaveformLevels} />
          </div>

          {/* Primary Microphone / Control Row */}
          <div className="flex w-full flex-col items-center gap-4">
            {!isLiveSession ? (
              <button
                type="button"
                onClick={() => void startLiveSession(mode, preferredVoice)}
                className="btn-story-primary inline-flex min-h-[62px] w-full max-w-xs items-center justify-center gap-3 rounded-2xl bg-brand px-8 py-4 text-lg font-bold text-white transition-all hover:bg-brand-hover"
              >
                <Mic className="h-6 w-6" strokeWidth={2.4} />
                <span>{voiceState === 'ended' ? 'Talk Again' : 'Start Talking'}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-3">
                {voiceState === 'speaking' ? (
                  <button
                    type="button"
                    onClick={handleInterrupt}
                    className="btn-story-gold inline-flex min-h-[58px] items-center gap-2.5 rounded-2xl bg-marigold-accent px-6 py-3 text-base font-bold text-white transition-all hover:bg-marigold"
                  >
                    <Hand className="h-5 w-5" />
                    <span>Interrupt & Speak</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`inline-flex min-h-[58px] items-center gap-2.5 rounded-2xl px-6 py-3 text-base font-bold transition-all ${
                      muted
                        ? 'bg-marigold-soft text-marigold border-2 border-marigold-accent/40'
                        : 'btn-story-primary bg-brand text-white hover:bg-brand-hover'
                    }`}
                  >
                    {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                    <span>{muted ? 'Unmute Mic' : 'Pause Mic'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleEndSession()}
                  className="inline-flex min-h-[58px] items-center gap-2 rounded-2xl border-2 border-line bg-surface-muted px-5 py-3 text-sm font-bold text-ink transition-colors hover:border-brand/40"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>End Chat</span>
                </button>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="flex w-full items-start gap-2.5 rounded-2xl border border-marigold-accent/30 bg-marigold-soft p-4 text-left text-sm text-marigold"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {health && !health.geminiConfigured && (
              <div className="w-full rounded-2xl border border-marigold-accent/30 bg-marigold-soft p-3 text-xs text-marigold">
                Live voice needs the Gemini API key configured in Settings &gt; Secrets before conversations can start.
              </div>
            )}

            <p className="flex items-center gap-1.5 text-xs text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-brand shrink-0" />
              <span>Microphone audio streams live and is never saved as a recording.</span>
            </p>
          </div>
        </section>

        {/* Right: Live Transcript OR Session Wrap-Up */}
        <section className="card-storybook flex flex-col rounded-[2rem] border-2 border-line bg-surface lg:col-span-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <h2 className="font-display text-lg font-semibold text-ink">
              {voiceState === 'ended' ? 'Session summary' : 'Conversation transcript'}
            </h2>
            {messages.length > 0 && voiceState !== 'ended' && (
              <span className="text-xs text-ink-muted tabular-nums">
                {messages.length} {messages.length === 1 ? 'line' : 'lines'}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 min-h-[300px] max-h-[460px]">
            {voiceState === 'ended' ? (
              <div className="space-y-6">
                {analyzing ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-ink-muted gap-3">
                    <Loader2 className="h-6 w-6 animate-spin text-brand" />
                    <p className="text-sm">Finding new words and gentle tips from your chat...</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-brand">
                        {currentModeMeta.title} · {formatTimer(elapsedSeconds)}
                      </p>
                      <h3 className="font-display text-2xl font-bold text-ink">
                        {sessionSummary?.topic || 'Awesome speaking practice!'}
                      </h3>
                      <p className="text-sm leading-relaxed text-ink-muted">
                        {sessionSummary?.summary ||
                          'Thank you for speaking English with me today. Every conversation builds your confidence!'}
                      </p>
                    </div>

                    {sessionSummary && sessionSummary.newWords.length > 0 && (
                      <div className="space-y-3 border-t border-line pt-4">
                        <h4 className="font-display text-base font-semibold text-ink">
                          New words saved to Practice
                        </h4>
                        <div className="divide-y divide-line">
                          {sessionSummary.newWords.map((w) => (
                            <div
                              key={w.word}
                              className="flex items-start justify-between gap-3 py-3"
                            >
                              <div>
                                <p className="font-semibold text-ink capitalize">{w.word}</p>
                                <p className="text-xs text-ink-muted">{w.meaning}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handlePronounce(w.word)}
                                aria-label={`Hear pronunciation of ${w.word}`}
                                className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-line bg-surface-muted text-brand hover:bg-brand-soft"
                              >
                                <Volume2 className={`h-4 w-4 ${pronouncingWord === w.word ? 'animate-pulse' : ''}`} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {sessionSummary && sessionSummary.grammarTips.length > 0 && (
                      <div className="space-y-3 border-t border-line pt-4">
                        <h4 className="font-display text-base font-semibold text-ink">
                          Gentle sentence tips
                        </h4>
                        {sessionSummary.grammarTips.map((g, i) => (
                          <div
                            key={i}
                            className="rounded-2xl bg-marigold-soft p-4 text-sm space-y-1"
                          >
                            <p className="text-ink-muted">
                              Instead of: <span className="line-through">{g.said}</span>
                            </p>
                            <p className="font-semibold text-ink">
                              Try: &ldquo;{g.better}&rdquo;
                            </p>
                            <p className="text-xs text-ink-muted">{g.tip}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => void startLiveSession(mode, preferredVoice)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Start Another Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenLearning}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-ink hover:bg-surface-muted"
                      >
                        <span>View My Learning</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center space-y-5 py-6">
                <div className="space-y-1.5">
                  <p className="font-display text-lg font-semibold text-ink">
                    Not sure what to say first?
                  </p>
                  <p className="text-sm text-ink-muted">
                    Tap Start Talking to hear SpeakBuddy greet you, or pick a starter idea below.
                  </p>
                </div>
                <div className="flex flex-col gap-2.5">
                  {currentModeMeta.starters.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void handleSendText(starter)}
                      className="min-h-[44px] rounded-2xl border border-line bg-canvas px-4 py-3 text-left text-sm font-medium text-ink transition-colors hover:border-brand/40 hover:bg-brand-soft/40"
                    >
                      &ldquo;{starter}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'child' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'child'
                          ? 'bg-brand text-white'
                          : 'bg-surface-muted text-ink'
                      }`}
                    >
                      <p className="mb-1 text-[11px] font-semibold opacity-75">
                        {msg.role === 'child' ? 'You' : 'SpeakBuddy'}
                      </p>
                      <p>{msg.text}</p>
                    </div>
                  </div>
                ))}
                <div ref={transcriptEndRef} />
              </>
            )}
          </div>

          {/* Optional quiet text input (works both inside Live API and as mic-free fallback) */}
          {voiceState !== 'ended' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendText(draftText);
              }}
              className="flex items-center gap-2 border-t border-line bg-canvas/60 p-3"
            >
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={isLiveSession ? 'Or type a message to SpeakBuddy...' : 'No mic right now? Type a sentence here...'}
                maxLength={500}
                className="min-h-[44px] flex-1 rounded-xl border border-line bg-surface px-4 py-2 text-sm text-ink placeholder:text-ink-muted/70"
              />
              <button
                type="submit"
                disabled={!draftText.trim() || sendingText}
                aria-label="Send message"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-brand text-white transition-colors hover:bg-brand-hover disabled:opacity-40"
              >
                {sendingText ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
