import { t } from '@/i18n';
import type { AudioPaths } from '@/types/Transcript';

export type PreparedPlaybackAudio = {
  context: AudioContext;
  instrumental: AudioBuffer;
  vocals: AudioBuffer | null;
};

async function fetchAudio(url: string, vocals: boolean, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(
      t(vocals ? 'playback.audio.vocalsFetchError' : 'playback.audio.instrumentalFetchError', {
        status: response.status,
      }),
    );
  }
  return response.arrayBuffer();
}

export async function loadPlaybackAudio(
  context: AudioContext,
  paths: AudioPaths,
  signal: AbortSignal,
): Promise<PreparedPlaybackAudio> {
  const [instrumentalData, vocalsData] = await Promise.all([
    fetchAudio(paths.instrumental, false, signal),
    paths.vocals === null ? null : fetchAudio(paths.vocals, true, signal),
  ]);
  signal.throwIfAborted();
  const [instrumental, vocals] = await Promise.all([
    context.decodeAudioData(instrumentalData),
    vocalsData === null ? null : context.decodeAudioData(vocalsData),
  ]);
  signal.throwIfAborted();
  return { context, instrumental, vocals };
}
