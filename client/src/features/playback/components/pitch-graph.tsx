import { PianoRoll } from '@/features/pitch/piano-roll';
import type { PianoRollSeries } from '@/features/pitch/types';
import { clampPlaybackScale } from '@/features/playback/lib/display-scale';
import { usePlaybackMicState } from '@/features/playback/providers';
import { playerDisplayName } from '@/features/playback/utils/player-display-name';
import { useTranslation } from '@/i18n';
import { playerColorOption } from '@/shared/player-colors';

export function PitchGraph({ scale = 1 }: { scale?: number | null }) {
  useTranslation();
  const { reference, currentTimeSec, players } = usePlaybackMicState();
  const series: PianoRollSeries[] = players.map((player) => {
    const { r, g, b } = playerColorOption(player.color).rgb;
    return {
      id: player.id,
      label: playerDisplayName(player, players),
      color: `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`,
      points: player.monitorPoints,
      measurement: player.measurement,
    };
  });

  return (
    <PianoRoll
      series={series}
      reference={reference}
      currentTimeSec={currentTimeSec}
      mode="karaoke"
      scale={clampPlaybackScale(scale)}
    />
  );
}
