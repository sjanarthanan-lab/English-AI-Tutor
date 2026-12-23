import { ALLOWED_VOICES, audioAi, isGeminiConfigured, type BuddyVoice } from './conversationAI.ts';
import { isSarvamConfigured } from './speechRecognition.ts';

export type TTSProvider = 'sarvam' | 'gemini';

export interface SynthesisResult {
  audioBase64: string;
  mimeType: string;
  provider: TTSProvider;
}

/**
 * Synthesizes child-friendly English speech via Sarvam AI (Bulbul) when
 * configured and requested, otherwise via Gemini 3.8 Flash Lite TTS.
 */
export async function synthesizeSpeech(
  text: string,
  voiceName: BuddyVoice = 'Zephyr',
  preferredProvider: TTSProvider = 'sarvam'
): Promise<SynthesisResult> {
  const cleanText = text.trim().slice(0, 1200);
  if (!cleanText) {
    throw new Error('Cannot synthesize empty text.');
  }

  if (preferredProvider === 'sarvam' && isSarvamConfigured()) {
    const sarvamKey = process.env.SARVAM_API_KEY!.trim();
    const response = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': sarvamKey,
      },
      body: JSON.stringify({
        inputs: [cleanText],
        target_language_code: 'en-IN',
        speaker: 'anushka',
        pace: 0.95,
        enable_preprocessing: true,
        model: 'bulbul:v2',
      }),
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Sarvam AI TTS failed (${response.status}): ${details.slice(0, 160)}`);
    }

    const data = (await response.json()) as { audios?: string[] };
    const firstAudio = data.audios?.[0];
    if (!firstAudio) {
      throw new Error('Sarvam AI TTS returned an empty audio payload.');
    }

    return {
      audioBase64: firstAudio,
      mimeType: 'audio/wav',
      provider: 'sarvam',
    };
  }

  if (!isGeminiConfigured()) {
    throw new Error('No text-to-speech service is configured on the server.');
  }

  const safeVoice: BuddyVoice = ALLOWED_VOICES.includes(voiceName) ? voiceName : 'Zephyr';

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: cleanText,
        annotations: [
          {
            type: 'speech_metadata',
            style: 'Warm, clear, patient, encouraging English tutor speaking to a child aged 8 to 14',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice: safeVoice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Gemini TTS did not return audio data.');
  }

  return {
    audioBase64: audio.data,
    mimeType: audio.mime_type || 'audio/wav',
    provider: 'gemini',
  };
}
