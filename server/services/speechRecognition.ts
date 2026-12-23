import { audioAi, isGeminiConfigured } from './conversationAI.ts';

export type STTProvider = 'sarvam' | 'gemini';

export interface TranscriptionResult {
  text: string;
  provider: STTProvider;
}

export function isSarvamConfigured(): boolean {
  return Boolean(process.env.SARVAM_API_KEY?.trim());
}

/**
 * Transcribes an audio clip via Sarvam AI (Saarika) when configured and selected,
 * otherwise routes through Gemini 3.5 Transcribe on the backend.
 */
export async function transcribeAudio(
  base64Audio: string,
  mimeType: string,
  preferredProvider: STTProvider = 'sarvam'
): Promise<TranscriptionResult> {
  const cleanMime = mimeType?.split(';')[0]?.trim() || 'audio/webm';

  if (preferredProvider === 'sarvam' && isSarvamConfigured()) {
    const sarvamKey = process.env.SARVAM_API_KEY!.trim();
    const audioBuffer = Buffer.from(base64Audio, 'base64');
    const ext = cleanMime.includes('wav') ? 'wav' : cleanMime.includes('mp3') ? 'mp3' : 'webm';
    const blob = new Blob([audioBuffer], { type: cleanMime });

    const form = new FormData();
    form.append('file', blob, `speech.${ext}`);
    form.append('model', 'saarika:v2.5');
    form.append('language_code', 'en-IN');

    const response = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': sarvamKey,
      },
      body: form,
    });

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Sarvam AI STT failed (${response.status}): ${details.slice(0, 160)}`);
    }

    const data = (await response.json()) as { transcript?: string };
    return {
      text: (data.transcript || '').trim(),
      provider: 'sarvam',
    };
  }

  if (!isGeminiConfigured()) {
    throw new Error('No speech-to-text service is configured on the server.');
  }

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: base64Audio,
        mime_type: cleanMime,
      },
      {
        type: 'text',
        text: 'Transcribe the spoken English audio verbatim without adding commentary.',
      },
    ],
    store: false,
  });

  return {
    text: (interaction.output_text || '').trim(),
    provider: 'gemini',
  };
}
