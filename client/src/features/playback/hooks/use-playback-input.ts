import { useCallback, useEffect } from 'react';

import type { NavAction } from '@/app/providers/nav-input-context';
import { useNavInput } from '@/features/menu/hooks/use-nav-input';
import { usePlaybackConfigPersist } from '@/features/playback/hooks/use-playback-config-persist';
import {
  usePlaybackMicActions,
  usePlaybackMicState,
  usePlaybackThemeActions,
  usePlaybackTranscriptActions,
  usePlaybackTranscriptState,
  usePlaybackTransportActions,
  usePlaybackTransportState,
} from '@/features/playback/providers';
import { usePlaybackStartupState } from '@/features/playback/providers/playback-startup-context';
import { useLatestRef } from '@/shared/hooks/use-latest-ref';
import type { AppConfig } from '@/types/AppConfig';

type KeyboardActions = {
  paused: boolean;
  guideVolume: number;
  masterVolume: number;
  guideAvailable: boolean;
  setGuideVolume: (volume: number) => void;
  setMasterVolume: (volume: number) => void;
  persistConfig: (patch: Partial<AppConfig>) => void;
  handlePause: () => void;
  handleContinue: () => void;
  cycleTheme: () => void;
  cycleFlavor: () => void;
  handleToggleMic: () => void;
  handleCycleMic: () => void;
  handleToggleMicMonitor: () => void;
  multiplayer: boolean;
  changeTempo: (delta: -1 | 1) => void;
  cycleLoop: () => void;
  jumpToLoopStart: () => void;
};

function handleGuideKey(key: string, actions: KeyboardActions): boolean {
  let next: number;
  if (key === 'g' || key === 'G') {
    next = actions.guideVolume > 0 ? 0 : 0.3;
  } else if (key === '=' || key === '+') {
    next = Math.min(1, actions.guideVolume + 0.1);
  } else if (key === '-') {
    next = Math.max(0, actions.guideVolume - 0.1);
  } else {
    return false;
  }

  if (actions.guideAvailable) {
    actions.setGuideVolume(next);
    actions.persistConfig({ guide_volume: next, master_volume: actions.masterVolume });
  }
  return true;
}

function handleMasterKey(key: string, actions: KeyboardActions): boolean {
  if (key !== '[' && key !== ']') {
    return false;
  }

  const next = Math.max(0, Math.min(1, actions.masterVolume + (key === ']' ? 0.1 : -0.1)));
  actions.setMasterVolume(next);
  actions.persistConfig({ master_volume: next, guide_volume: actions.guideVolume });
  return true;
}

function playbackShortcutBlocked(event: KeyboardEvent): boolean {
  const editing =
    event.target instanceof Element &&
    event.target.closest(
      'input:not([type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"])',
    ) !== null;
  const menuOpen = document.querySelector('[role="listbox"], [role="menu"]') !== null;
  return (
    event.defaultPrevented ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    editing ||
    menuOpen
  );
}

function handlePauseShortcut(event: KeyboardEvent, actions: KeyboardActions): boolean {
  if (event.key !== ' ') {
    return false;
  }
  if (event.target instanceof Element && event.target.closest('[data-nav-passthrough] button')) {
    return true;
  }
  event.preventDefault();
  if (actions.paused) {
    actions.handleContinue();
  } else {
    actions.handlePause();
  }
  return true;
}

function handlePracticeShortcut(event: KeyboardEvent, actions: KeyboardActions): boolean {
  if (event.repeat || event.shiftKey) {
    return false;
  }

  switch (event.key.toLowerCase()) {
    case ',':
    case '.':
      actions.changeTempo(event.key === ',' ? -1 : 1);
      break;
    case 'l':
      actions.cycleLoop();
      break;
    case 'k':
      actions.jumpToLoopStart();
      break;
    default:
      return false;
  }
  event.preventDefault();
  return true;
}

function handleKeyboardShortcut(event: KeyboardEvent, actions: KeyboardActions): void {
  if (
    playbackShortcutBlocked(event) ||
    handlePauseShortcut(event, actions) ||
    handlePracticeShortcut(event, actions)
  ) {
    return;
  }
  if (actions.paused || handleGuideKey(event.key, actions) || handleMasterKey(event.key, actions)) {
    return;
  }

  if (actions.multiplayer && ['m', 'n'].includes(event.key.toLowerCase())) {
    return;
  }

  const shortcuts: Readonly<Record<string, () => void>> = {
    t: actions.cycleTheme,
    f: actions.cycleFlavor,
    m: actions.handleToggleMic,
    n: actions.handleCycleMic,
    r: actions.handleToggleMicMonitor,
  };
  shortcuts[event.key.toLowerCase()]?.();
}

function directionStep(action: NavAction): number {
  if (action.up || action.left) {
    return -1;
  }
  return action.down || action.right ? 1 : 0;
}

function handleRollMenu(action: NavAction): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active.closest('[role="listbox"]') === null) {
    return false;
  }
  const actions: [boolean, string][] = [
    [action.up, 'ArrowUp'],
    [action.down, 'ArrowDown'],
    [action.confirm, 'Enter'],
    [action.back, 'Escape'],
  ];
  const key = actions.find(([pressed]) => pressed)?.[1];
  if (key !== undefined) {
    active.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }
  return true;
}

function handlePlaybackControlInput(action: NavAction): boolean {
  const controls = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[data-playback-tempo] button:not([disabled]), [data-playback-loop] button:not([disabled]), [data-piano-roll] button:not([disabled])',
    ),
  );
  const index = controls.findIndex((control) => control === document.activeElement);
  if (action.confirm && index >= 0) {
    controls[index].click();
    return true;
  }
  const step = directionStep(action);
  if (step !== 0) {
    const next = index < 0 ? 0 : (index + step + controls.length) % controls.length;
    controls[next]?.focus();
    return true;
  }
  return false;
}

/**
 * Wires keyboard + gamepad input for the playback session. Reads everything it
 * needs from the playback contexts; only the app config is passed in so we can
 * persist volume changes without coupling this hook to the config query.
 */
export function usePlaybackInput(config: AppConfig | null, enabled = true) {
  const { started } = usePlaybackStartupState();
  const { paused, isPlaying, isReady, guideVolume, masterVolume, guideAvailable } =
    usePlaybackTransportState();
  const interactive = started && (isPlaying || paused);
  const {
    getCurrentTime,
    setGuideVolume,
    setMasterVolume,
    handlePause,
    handleContinue,
    changeTempo,
    cycleLoop,
    jumpToLoopStart,
  } = usePlaybackTransportActions();
  const { cycleTheme, cycleFlavor } = usePlaybackThemeActions();
  const { firstSegmentStart, lastSegmentEnd, introSkipLeadSec } = usePlaybackTranscriptState();
  const { handleSkipIntro, handleSkipOutro } = usePlaybackTranscriptActions();
  const { handleToggleMic, handleCycleMic, handleToggleMicMonitor } = usePlaybackMicActions();
  const { multiplayer } = usePlaybackMicState();

  const persistConfig = usePlaybackConfigPersist(config);

  const pausedRef = useLatestRef(paused);

  const skipGap = useCallback(() => {
    if (!isReady) {
      return;
    }
    const time = getCurrentTime();
    if (time < firstSegmentStart - introSkipLeadSec) {
      handleSkipIntro();
    } else if (time > lastSegmentEnd + 1) {
      handleSkipOutro();
    }
  }, [
    isReady,
    getCurrentTime,
    firstSegmentStart,
    introSkipLeadSec,
    lastSegmentEnd,
    handleSkipIntro,
    handleSkipOutro,
  ]);

  useNavInput(
    useCallback(
      (action) => {
        if (!enabled || !interactive || pausedRef.current) {
          return;
        }
        if (handleRollMenu(action)) {
          return;
        }
        if (action.back) {
          handlePause();
          return;
        }

        if (handlePlaybackControlInput(action)) {
          return;
        }

        if (action.confirm) {
          skipGap();
        }
      },
      [enabled, handlePause, interactive, pausedRef, skipGap],
    ),
  );

  useEffect(() => {
    if (!enabled || !interactive) {
      return undefined;
    }
    const actions: KeyboardActions = {
      paused,
      guideVolume,
      masterVolume,
      guideAvailable,
      setGuideVolume,
      setMasterVolume,
      persistConfig,
      handlePause,
      handleContinue,
      cycleTheme,
      cycleFlavor,
      handleToggleMic,
      handleCycleMic,
      handleToggleMicMonitor,
      multiplayer,
      changeTempo,
      cycleLoop,
      jumpToLoopStart,
    };
    const onKeyDown = (event: KeyboardEvent) => handleKeyboardShortcut(event, actions);

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    enabled,
    interactive,
    paused,
    guideVolume,
    masterVolume,
    guideAvailable,
    setGuideVolume,
    setMasterVolume,
    cycleTheme,
    cycleFlavor,
    persistConfig,
    handlePause,
    handleContinue,
    handleToggleMic,
    handleCycleMic,
    handleToggleMicMonitor,
    multiplayer,
    changeTempo,
    cycleLoop,
    jumpToLoopStart,
  ]);
}
