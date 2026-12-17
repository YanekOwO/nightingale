import type { PlaybackButtonAction } from '@/features/playback/components/playback-action-buttons';
import {
  usePlaybackTransportActions,
  usePlaybackTransportState,
  type PlaybackTransportState,
} from '@/features/playback/providers';
import { usePlaybackStartupState } from '@/features/playback/providers/playback-startup-context';
import { t, useTranslation } from '@/i18n';
import { formatSeconds } from '@/shared/utils/format-duration';

function formatLoopTime(songTime: number, tempo: number, duration: number): string {
  const time = Math.max(0, Math.min(duration, songTime / tempo));
  return `${formatSeconds(time)}.${Math.floor(time * 10) % 10}`;
}

function loopControlsDisabled(started: boolean, state: PlaybackTransportState): boolean {
  return (
    !started ||
    !state.isReady ||
    state.isFinished ||
    !(state.isPlaying || state.paused) ||
    state.isChangingTempo
  );
}

export function useLoopControls(): { status: string; actions: PlaybackButtonAction[] } {
  useTranslation();
  const { started } = usePlaybackStartupState();
  const state = usePlaybackTransportState();
  const { loop, tempo, duration } = state;
  const { cycleLoop, jumpToLoopStart, clearLoop } = usePlaybackTransportActions();
  const disabled = loopControlsDisabled(started, state);
  const start = loop.kind === 'off' ? '' : formatLoopTime(loop.start, tempo, duration);
  let status: string;
  let label: string;

  switch (loop.kind) {
    case 'off':
      status = t('playback.loop.off');
      label = t('playback.loop.setStart');
      break;
    case 'start':
      status = t('playback.loop.start', { start });
      label = t('playback.loop.setEnd');
      break;
    case 'active':
      status = t('playback.loop.active', {
        start,
        end: formatLoopTime(loop.end, tempo, duration),
      });
      label = t('playback.loop.clear');
      break;
  }

  const actions: PlaybackButtonAction[] = [
    { id: 'loop-cycle', label, onClick: cycleLoop, shortcut: 'L', disabled },
    {
      id: 'loop-jump',
      label: t('playback.loop.jump'),
      onClick: jumpToLoopStart,
      shortcut: 'K',
      disabled: disabled || loop.kind === 'off',
    },
  ];
  if (loop.kind === 'start') {
    actions.push({
      id: 'loop-clear',
      label: t('playback.loop.clear'),
      onClick: clearLoop,
      disabled,
    });
  }

  return { status, actions };
}
