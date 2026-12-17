import { z } from 'zod';

import { playbackAdapter } from './playback';
import { invoke } from './runtime';

const tempoSchema = z.number().min(0.5).max(2).multipleOf(0.1);

const requestSchema = z.object({
  fileHash: z.string().regex(/^[a-f0-9]{32}$/),
  key: z.string().regex(/^(?:C#?|D#?|E|F#?|G#?|A#?|B)m?$/),
  keyOffset: z.number().int().min(-5).max(5),
  tempo: tempoSchema,
});

const preparedSchema = z.object({
  tempo: tempoSchema,
  audioPaths: z.object({
    instrumental: z.string().min(1),
    vocals: z.string().min(1).nullable(),
  }),
});

export type PreparePlaybackTempoInput = z.infer<typeof requestSchema>;
export type PreparedPlaybackTempo = z.infer<typeof preparedSchema>;

export async function preparePlaybackTempo(
  input: PreparePlaybackTempoInput,
): Promise<PreparedPlaybackTempo> {
  const args = requestSchema.parse(input);
  const prepared = preparedSchema.parse(await invoke('prepare_playback_tempo', args));
  await playbackAdapter.init();
  return {
    tempo: prepared.tempo,
    audioPaths: {
      instrumental: playbackAdapter.toMediaUrl(prepared.audioPaths.instrumental),
      vocals:
        prepared.audioPaths.vocals === null
          ? null
          : playbackAdapter.toMediaUrl(prepared.audioPaths.vocals),
    },
  };
}
