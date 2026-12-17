import { t } from '@/i18n';

export type AudioLoop = {
  start: number;
  end: number;
};

export function validateAudioLoop(loop: AudioLoop | null, duration: number): void {
  if (
    loop !== null &&
    (!Number.isFinite(loop.start) ||
      !Number.isFinite(loop.end) ||
      loop.start < 0 ||
      loop.end <= loop.start ||
      loop.end > duration)
  ) {
    throw new RangeError(t('playback.loop.invalidRange'));
  }
}

export function loopPosition(position: number, loop: AudioLoop | null) {
  if (loop === null || position < loop.end) {
    return { time: position, iteration: 0 };
  }

  const length = loop.end - loop.start;
  const elapsed = position - loop.end;
  return {
    time: loop.start + (elapsed % length),
    iteration: 1 + Math.floor(elapsed / length),
  };
}

export function createLoopSource(
  context: AudioContext,
  buffer: AudioBuffer,
  destination: GainNode,
  loop: AudioLoop | null,
): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  source.loop = loop !== null;
  source.loopStart = loop?.start ?? 0;
  source.loopEnd = loop?.end ?? 0;
  return source;
}

export function prepareLoopVocals(
  context: AudioContext,
  vocals: AudioBuffer | null,
  loop: AudioLoop | null,
): AudioBuffer | null {
  if (vocals === null || loop === null || vocals.duration >= loop.end) {
    return vocals;
  }

  const padded = context.createBuffer(
    vocals.numberOfChannels,
    Math.ceil(loop.end * vocals.sampleRate),
    vocals.sampleRate,
  );
  for (let channel = 0; channel < vocals.numberOfChannels; channel += 1) {
    padded.copyToChannel(vocals.getChannelData(channel), channel);
  }
  return padded;
}
