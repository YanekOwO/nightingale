/**
 * Web Audio–based playback for instrumental + guide vocals, with a shared
 * rAF tick that notifies subscribers for visuals (background sync, lyrics, HUD).
 * The returned API object is referentially stable across renders when its fields are unchanged.
 *
 * Graph: instrumental buffer → master gain → destination; vocals buffer → guide gain → master gain.
 * Playback position is derived from AudioContext.currentTime and a (offset, contextTimeAtStart)
 * pair because BufferSourceNode is one-shot: pause/seek recreate sources rather than mutating time.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { PlaybackAdapter } from '@/bridge/playback';
import { playbackAdapter } from '@/bridge/playback';
import {
  type AudioLoop,
  createLoopSource,
  loopPosition,
  prepareLoopVocals,
  validateAudioLoop,
} from '@/features/playback/lib/audio-loop';
import {
  loadPlaybackAudio,
  type PreparedPlaybackAudio,
} from '@/features/playback/lib/load-playback-audio';
import { t } from '@/i18n';
import type { AudioPaths } from '@/types/Transcript';

export type PlaybackTimeEvent = 'tick' | 'seek' | 'pause' | 'tempo';
export type TimeSubscriber = (time: number, event: PlaybackTimeEvent) => void;
export type { AudioLoop } from '@/features/playback/lib/audio-loop';

type InitialVolumes = {
  guide: number;
  master: number;
};

export type AudioPlayer = {
  getCurrentTime: () => number;
  subscribe: (fn: TimeSubscriber) => () => void;
  duration: number;
  isReady: boolean;
  isPlaying: boolean;
  isFinished: boolean;
  error: string | null;
  guideVolume: number;
  masterVolume: number;
  /** False for LRC-provided songs without stems: the original mix plays and
   * there is no separate guide vocal track to control. */
  guideAvailable: boolean;
  play: () => void;
  pause: () => void;
  resume: () => void;
  seek: (time: number) => void;
  setLoop: (loop: AudioLoop | null, position?: number) => void;
  setGuideVolume: (v: number) => void;
  setMasterVolume: (v: number) => void;
  cleanup: () => void;
  getVocalsBuffer: () => AudioBuffer | null;
  getAudioContext: () => AudioContext | null;
  prepareReplacement: (paths: AudioPaths, signal: AbortSignal) => Promise<PreparedPlaybackAudio>;
  commitReplacement: (
    prepared: PreparedPlaybackAudio,
    position: number,
    timelineScale: number,
  ) => boolean;
  notifyTempoChange: () => void;
};

export function useAudioPlayer(
  fileHash: string,
  initialVolumes: InitialVolumes,
  enabled: boolean,
  adapter: PlaybackAdapter = playbackAdapter,
): AudioPlayer {
  const { guide: initialGuideVolume, master: initialMasterVolume } = initialVolumes;
  const ctxRef = useRef<AudioContext | null>(null);
  const instrumentalBufRef = useRef<AudioBuffer | null>(null);
  const vocalsBufRef = useRef<AudioBuffer | null>(null);
  const playbackVocalsBufRef = useRef<AudioBuffer | null>(null);
  const loopRef = useRef<AudioLoop | null>(null);
  /** Preserve B when a reprocessed buffer's rounded duration temporarily clips it. */
  const requestedLoopRef = useRef<AudioLoop | null>(null);
  const loopIterationRef = useRef(0);
  const instrumentalSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const vocalsSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const vocalsGainRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const rafRef = useRef<number>(0);
  const currentTimeRef = useRef(0);
  const subscribersRef = useRef<Set<TimeSubscriber>>(new Set());
  /** Logical playback position (seconds) when the current sources were started. */
  const startOffsetRef = useRef(0);
  /** ctx.currentTime at the moment the current sources started (anchors wall-clock math). */
  const startContextTimeRef = useRef(0);
  const playingRef = useRef(false);
  /** Set on cleanup so async decode/start and onended ignore stale work after unmount. */
  const cancelledRef = useRef(false);
  const loadingRef = useRef<AbortController | null>(null);

  const [duration, setDuration] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guideVolume, setGuideVolumeState] = useState(initialGuideVolume);
  const [masterVolume, setMasterVolumeState] = useState(initialMasterVolume);
  const [guideAvailable, setGuideAvailable] = useState(true);

  const getVocalsBuffer = useCallback(() => vocalsBufRef.current, []);

  const getAudioContext = useCallback(() => ctxRef.current, []);

  const readPosition = useCallback(() => {
    const ctx = ctxRef.current;
    if (!ctx || !playingRef.current) {
      return { time: currentTimeRef.current, iteration: loopIterationRef.current };
    }

    const position = startOffsetRef.current + (ctx.currentTime - startContextTimeRef.current);
    return loopPosition(position, loopRef.current);
  }, []);

  const getCurrentTime = useCallback(() => readPosition().time, [readPosition]);

  const subscribe = useCallback((fn: TimeSubscriber) => {
    subscribersRef.current.add(fn);

    return () => {
      subscribersRef.current.delete(fn);
    };
  }, []);

  const notifySubscribers = useCallback((currentTime: number, event: PlaybackTimeEvent) => {
    for (const fn of subscribersRef.current) {
      fn(currentTime, event);
    }
  }, []);

  const capturePosition = useCallback(() => {
    const { time, iteration } = readPosition();
    const loop = loopRef.current;
    if (loop !== null && iteration > loopIterationRef.current) {
      loopIterationRef.current = iteration;
      notifySubscribers(loop.start, 'seek');
    }
    currentTimeRef.current = time;
    return time;
  }, [notifySubscribers, readPosition]);

  const stopSources = useCallback(() => {
    playingRef.current = false;

    try {
      instrumentalSrcRef.current?.stop();
    } catch {
      /* BufferSourceNode throws if stopped twice */
    }
    try {
      vocalsSrcRef.current?.stop();
    } catch {
      /* BufferSourceNode throws if stopped twice */
    }

    instrumentalSrcRef.current = null;
    vocalsSrcRef.current = null;
  }, []);

  const startSources = useCallback(
    (
      offset: number,
      loop: AudioLoop | null = loopRef.current,
      vocBuf: AudioBuffer | null = playbackVocalsBufRef.current,
    ) => {
      const ctx = ctxRef.current;
      const instBuf = instrumentalBufRef.current;
      const gainNode = vocalsGainRef.current;
      const masterGainNode = masterGainRef.current;

      if (cancelledRef.current || !ctx || !instBuf || !masterGainNode) {
        return;
      }

      const clamped = loopPosition(Math.max(0, Math.min(offset, instBuf.duration)), loop).time;

      const instSrc = createLoopSource(ctx, instBuf, masterGainNode, loop);
      const vocSrc =
        vocBuf !== null && gainNode !== null ? createLoopSource(ctx, vocBuf, gainNode, loop) : null;

      instSrc.addEventListener(
        'ended',
        () => {
          if (
            !cancelledRef.current &&
            playingRef.current &&
            instrumentalSrcRef.current === instSrc &&
            loopRef.current === null
          ) {
            playingRef.current = false;
            currentTimeRef.current = instBuf.duration;
            startOffsetRef.current = instBuf.duration;

            setIsFinished(true);
            setIsPlaying(false);
          }
        },
        { once: true },
      );

      stopSources();
      loopRef.current = loop;
      playbackVocalsBufRef.current = vocBuf;
      loopIterationRef.current = 0;
      startOffsetRef.current = clamped;
      currentTimeRef.current = clamped;
      const startTime = ctx.currentTime;
      startContextTimeRef.current = startTime;

      instSrc.start(startTime, clamped);
      instrumentalSrcRef.current = instSrc;

      if (vocSrc !== null) {
        vocSrc.start(startTime, clamped);
        vocalsSrcRef.current = vocSrc;
      }

      playingRef.current = true;
    },
    [stopSources],
  );

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const controller = new AbortController();
    loadingRef.current = controller;

    cancelledRef.current = false;
    playingRef.current = false;

    startOffsetRef.current = 0;
    startContextTimeRef.current = 0;
    currentTimeRef.current = 0;
    loopRef.current = null;
    requestedLoopRef.current = null;
    loopIterationRef.current = 0;

    const ctx = new AudioContext();
    ctxRef.current = ctx;

    const masterGainNode = ctx.createGain();
    masterGainNode.gain.value = Math.max(0, Math.min(1, initialMasterVolume));
    masterGainNode.connect(ctx.destination);
    masterGainRef.current = masterGainNode;

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0, Math.min(1, initialGuideVolume));
    gainNode.connect(masterGainNode);
    vocalsGainRef.current = gainNode;

    const isCancelled = () => controller.signal.aborted || cancelledRef.current;

    adapter
      .getAudioPaths(fileHash)
      .then(async (paths) => {
        if (isCancelled()) {
          return undefined;
        }

        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const prepared = await loadPlaybackAudio(ctx, paths, controller.signal);

        if (isCancelled()) {
          return undefined;
        }

        instrumentalBufRef.current = prepared.instrumental;
        vocalsBufRef.current = prepared.vocals;
        playbackVocalsBufRef.current = prepared.vocals;

        setGuideAvailable(prepared.vocals !== null);
        setDuration(prepared.instrumental.duration);
        setIsReady(true);
        return undefined;
      })
      .catch((e: unknown) => {
        if (!isCancelled()) {
          setError(
            t('playback.audio.loadError', {
              error: e instanceof Error ? e.message : String(e),
            }),
          );
        }
      });

    let lastNotify = 0;
    const NOTIFY_INTERVAL = 33;

    const tick = () => {
      if (isCancelled()) {
        return;
      }

      if (playingRef.current) {
        const now = performance.now();

        if (now - lastNotify >= NOTIFY_INTERVAL) {
          lastNotify = now;
          notifySubscribers(capturePosition(), 'tick');
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      controller.abort();
      cancelAnimationFrame(rafRef.current);
      stopSources();
      instrumentalBufRef.current = null;
      vocalsBufRef.current = null;
      playbackVocalsBufRef.current = null;
      loopRef.current = null;
      requestedLoopRef.current = null;
      vocalsGainRef.current = null;
      masterGainRef.current = null;
      void ctx.close();
      ctxRef.current = null;
    };
  }, [
    adapter,
    capturePosition,
    enabled,
    fileHash,
    initialGuideVolume,
    initialMasterVolume,
    notifySubscribers,
    stopSources,
  ]);

  const play = useCallback(() => {
    if (playingRef.current) {
      return;
    }
    startSources(startOffsetRef.current);
    setIsPlaying(playingRef.current);
  }, [startSources]);

  const pause = useCallback(() => {
    startOffsetRef.current = capturePosition();
    stopSources();
    notifySubscribers(currentTimeRef.current, 'pause');
    setIsPlaying(false);
  }, [capturePosition, notifySubscribers, stopSources]);

  const resume = useCallback(() => {
    if (playingRef.current) {
      return;
    }
    startSources(startOffsetRef.current);
    setIsPlaying(playingRef.current);
  }, [startSources]);

  const prepareReplacement = useCallback((paths: AudioPaths, signal: AbortSignal) => {
    const context = ctxRef.current;
    if (context === null || cancelledRef.current) {
      return Promise.reject(new DOMException('Playback ended', 'AbortError'));
    }
    return loadPlaybackAudio(context, paths, signal);
  }, []);

  const commitReplacement = useCallback(
    (prepared: PreparedPlaybackAudio, position: number, timelineScale: number): boolean => {
      if (cancelledRef.current || prepared.context !== ctxRef.current) {
        return false;
      }
      if (!Number.isFinite(timelineScale) || timelineScale <= 0 || !Number.isFinite(position)) {
        throw new RangeError(t('playback.loop.invalidRange'));
      }
      const previousLoop = requestedLoopRef.current;
      const requestedLoop =
        previousLoop === null
          ? null
          : {
              start: previousLoop.start * timelineScale,
              end: previousLoop.end * timelineScale,
            };
      const loop =
        requestedLoop === null
          ? null
          : {
              start: requestedLoop.start,
              end: Math.min(requestedLoop.end, prepared.instrumental.duration),
            };
      validateAudioLoop(loop, prepared.instrumental.duration);
      const playbackVocals = prepareLoopVocals(prepared.context, prepared.vocals, loop);
      const offset = loopPosition(
        Math.max(0, Math.min(position, prepared.instrumental.duration)),
        loop,
      ).time;

      capturePosition();
      stopSources();
      instrumentalBufRef.current = prepared.instrumental;
      vocalsBufRef.current = prepared.vocals;
      playbackVocalsBufRef.current = playbackVocals;
      loopRef.current = loop;
      requestedLoopRef.current = requestedLoop;
      loopIterationRef.current = 0;
      startOffsetRef.current = offset;
      currentTimeRef.current = offset;
      setDuration(prepared.instrumental.duration);
      setGuideAvailable(prepared.vocals !== null);
      setIsFinished(false);
      setIsPlaying(false);
      return true;
    },
    [capturePosition, stopSources],
  );

  const notifyTempoChange = useCallback(() => {
    notifySubscribers(currentTimeRef.current, 'tempo');
  }, [notifySubscribers]);

  const seek = useCallback(
    (time: number) => {
      if (!Number.isFinite(time) || instrumentalBufRef.current === null) {
        return;
      }
      const offset = loopPosition(
        Math.max(0, Math.min(time, instrumentalBufRef.current.duration)),
        loopRef.current,
      ).time;
      const wasPlaying = playingRef.current;
      capturePosition();

      if (wasPlaying) {
        startSources(offset);
      } else {
        startOffsetRef.current = offset;
        currentTimeRef.current = offset;
        loopIterationRef.current = 0;
      }

      notifySubscribers(offset, 'seek');
      setIsFinished(false);
    },
    [capturePosition, startSources, notifySubscribers],
  );

  const setLoop = useCallback(
    (loop: AudioLoop | null, position?: number) => {
      const context = ctxRef.current;
      const instrumental = instrumentalBufRef.current;
      if (cancelledRef.current || context === null || instrumental === null) {
        return;
      }
      validateAudioLoop(loop, instrumental.duration);
      if (position !== undefined && !Number.isFinite(position)) {
        throw new RangeError(t('playback.loop.invalidRange'));
      }
      const playbackVocals = prepareLoopVocals(context, vocalsBufRef.current, loop);
      const wasPlaying = playingRef.current;
      const current = capturePosition();
      const offset = loopPosition(
        Math.max(0, Math.min(position ?? current, instrumental.duration)),
        loop,
      ).time;

      if (wasPlaying) {
        startSources(offset, loop, playbackVocals);
      } else {
        loopRef.current = loop;
        playbackVocalsBufRef.current = playbackVocals;
        loopIterationRef.current = 0;
        startOffsetRef.current = offset;
        currentTimeRef.current = offset;
      }
      requestedLoopRef.current = loop;
      if (position !== undefined) {
        notifySubscribers(offset, 'seek');
        setIsFinished(false);
      }
    },
    [capturePosition, notifySubscribers, startSources],
  );

  const setGuideVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));

    setGuideVolumeState(clamped);

    if (vocalsGainRef.current) {
      vocalsGainRef.current.gain.value = clamped;
    }
  }, []);

  const setMasterVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));

    setMasterVolumeState(clamped);

    if (masterGainRef.current) {
      masterGainRef.current.gain.value = clamped;
    }
  }, []);

  const cleanup = useCallback(() => {
    cancelledRef.current = true;
    loadingRef.current?.abort();

    cancelAnimationFrame(rafRef.current);

    stopSources();
    playbackVocalsBufRef.current = null;
    loopRef.current = null;
    requestedLoopRef.current = null;

    void ctxRef.current?.close();
    ctxRef.current = null;
  }, [stopSources]);

  return useMemo(
    () => ({
      getCurrentTime,
      subscribe,
      duration,
      isReady,
      isPlaying,
      isFinished,
      error,
      guideVolume,
      masterVolume,
      guideAvailable,
      play,
      pause,
      resume,
      seek,
      setLoop,
      setGuideVolume,
      setMasterVolume,
      cleanup,
      getVocalsBuffer,
      getAudioContext,
      prepareReplacement,
      commitReplacement,
      notifyTempoChange,
    }),
    [
      getCurrentTime,
      subscribe,
      duration,
      isReady,
      isPlaying,
      isFinished,
      error,
      guideVolume,
      masterVolume,
      guideAvailable,
      play,
      pause,
      resume,
      seek,
      setLoop,
      setGuideVolume,
      setMasterVolume,
      cleanup,
      getVocalsBuffer,
      getAudioContext,
      prepareReplacement,
      commitReplacement,
      notifyTempoChange,
    ],
  );
}
