import { MinusIcon, PlusIcon } from 'lucide-react';

import { MAX_PLAYBACK_TEMPO, MIN_PLAYBACK_TEMPO } from '@/features/playback/lib/tempo';
import {
  usePlaybackTransportActions,
  usePlaybackTransportState,
} from '@/features/playback/providers';
import { usePlaybackStartupState } from '@/features/playback/providers/playback-startup-context';
import { t, useTranslation } from '@/i18n';
import { Button } from '@/shared/components/ui/button';

import { ShortcutKeys } from './playback-hud-setting';

export function TempoControls({ showShortcuts }: { showShortcuts: boolean }) {
  useTranslation();
  const { started } = usePlaybackStartupState();
  const { tempo, isReady, isPlaying, paused, tempoAvailable, isChangingTempo } =
    usePlaybackTransportState();
  const { changeTempo } = usePlaybackTransportActions();

  if (!tempoAvailable) {
    return (
      <span className="max-w-72 text-xs text-white/60">{t('playback.tempo.unavailable')}</span>
    );
  }

  const interactive = started && (isPlaying || paused);
  const disabled = !interactive || !isReady || isChangingTempo;

  return (
    <div data-playback-tempo className="flex max-w-72 flex-wrap items-center gap-1 text-white/70">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="[@media(any-pointer:coarse)]:size-11"
        disabled={disabled || tempo <= MIN_PLAYBACK_TEMPO}
        aria-label={t('playback.tempo.slower')}
        aria-keyshortcuts=","
        title={t('playback.tempo.slower')}
        onClick={() => changeTempo(-1)}
      >
        <MinusIcon aria-hidden="true" />
      </Button>
      <output className="text-xs tabular-nums" aria-live="polite">
        {t('playback.tempo.speed', { speed: tempo.toFixed(1) })}
      </output>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="[@media(any-pointer:coarse)]:size-11"
        disabled={disabled || tempo >= MAX_PLAYBACK_TEMPO}
        aria-label={t('playback.tempo.faster')}
        aria-keyshortcuts="."
        title={t('playback.tempo.faster')}
        onClick={() => changeTempo(1)}
      >
        <PlusIcon aria-hidden="true" />
      </Button>
      {showShortcuts && (
        <span className="flex gap-1" aria-hidden="true">
          <ShortcutKeys keys={[',', '.']} />
        </span>
      )}
    </div>
  );
}
