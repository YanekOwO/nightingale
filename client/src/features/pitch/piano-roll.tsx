import { ArrowDownIcon, ArrowUpIcon, RotateCcwIcon } from 'lucide-react';
import { useId, useState } from 'react';

import { noteName, pitchNote } from '@/features/pitch/notes';
import type { PianoRollSeries, PitchMeasurement, PitchReference } from '@/features/pitch/types';
import { usePianoRollCanvas } from '@/features/pitch/use-piano-roll-canvas';
import { formatNumber, t, tp, useTranslation } from '@/i18n';
import { Button } from '@/shared/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';

type PianoRollProps = {
  series: readonly PianoRollSeries[];
  reference: PitchReference;
  currentTimeSec: number;
  mode: 'karaoke' | 'standalone';
  scale?: number;
};

const WINDOWS = [5, 10, 20, 30];
const CONTROL_CLASS =
  'h-9 border-white/25 bg-black/20 text-white hover:bg-white/15 hover:text-white';

function ReferenceReading({ reference, timeSec }: { reference: PitchReference; timeSec: number }) {
  if (reference.status === 'loading') {
    return <output className="text-xs text-slate-300">{t('pitch.referenceLoading')}</output>;
  }
  if (reference.status === 'failed') {
    return (
      <output className="text-xs text-amber-200">
        {t('pitch.referenceFailed', { error: reference.error })}
      </output>
    );
  }
  if (reference.status === 'unavailable') {
    return <output className="text-xs text-slate-300">{t('pitch.referenceUnavailable')}</output>;
  }
  const index = Math.floor(timeSec / reference.track.intervalSec);
  const hz = reference.track.pitches[index] ?? null;
  const note = hz === null ? t('pitch.noReading') : pitchNote(hz).note;
  return (
    <p className="flex items-center gap-2 text-xs text-blue-200">
      <span
        className="h-3 w-6 rounded-sm border border-blue-300/70 bg-blue-300/20"
        aria-hidden="true"
      />
      {t('pitch.referenceNote', { note })}
    </p>
  );
}

function MeasurementReading({ measurement }: { measurement: PitchMeasurement | null }) {
  const hz = measurement?.hz ?? null;
  if (hz === null) {
    return <span className="text-slate-400">{t('pitch.noReading')}</span>;
  }
  const note = pitchNote(hz);
  return (
    <>
      <strong className="text-lg font-semibold text-white">{note.note}</strong>
      <span>{t('pitch.hertz', { value: formatNumber(hz, { maximumFractionDigits: 1 }) })}</span>
      <span>
        {t('pitch.cents', {
          value: formatNumber(note.cents, { maximumFractionDigits: 0, signDisplay: 'always' }),
        })}
      </span>
    </>
  );
}

function SingerReading({ series }: { series: PianoRollSeries }) {
  const rms = series.measurement?.rms ?? 0;
  const db = Math.max(-60, Math.min(0, 20 * Math.log10(Math.max(rms, 0.000001))));
  const level = t('pitch.inputLevelValue', {
    value: formatNumber(db, { maximumFractionDigits: 0 }),
  });
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
      <span className="flex items-center gap-1.5 font-medium text-white">
        <span className="h-0.5 w-5" style={{ backgroundColor: series.color }} aria-hidden="true" />
        {series.label}
      </span>
      <output
        aria-label={t('pitch.actualPitch', { name: series.label })}
        className="flex items-baseline gap-2 tabular-nums"
      >
        <MeasurementReading measurement={series.measurement} />
      </output>
      <meter
        min={-60}
        max={0}
        value={db}
        aria-label={t('pitch.inputLevel', { name: series.label })}
        title={level}
        className="h-2 w-16"
      />
      <span className="sr-only">{level}</span>
    </div>
  );
}

type RollControlsProps = {
  windowSec: number;
  octaveOffset: number;
  onWindowChange: (seconds: number) => void;
  onOctaveChange: (octaves: number) => void;
};

function RollControls({
  windowSec,
  octaveOffset,
  onWindowChange,
  onOctaveChange,
}: RollControlsProps) {
  const windowLabelId = useId();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span id={windowLabelId} className="sr-only">
        {t('pitch.timeWindow')}
      </span>
      <Select
        value={String(windowSec)}
        onValueChange={(value) => {
          const next = Number(value);
          if (WINDOWS.includes(next)) {
            onWindowChange(next);
          }
        }}
      >
        <SelectTrigger aria-labelledby={windowLabelId} className={CONTROL_CLASS}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {WINDOWS.map((seconds) => (
            <SelectItem key={seconds} value={String(seconds)}>
              {tp('pitch.seconds', seconds)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={CONTROL_CLASS}
          aria-label={t('pitch.lowerRange')}
          disabled={octaveOffset <= -2}
          onClick={() => onOctaveChange(octaveOffset - 1)}
        >
          <ArrowDownIcon />
        </Button>
        <span
          className="min-w-20 text-center text-xs tabular-nums text-slate-200"
          aria-label={t('pitch.noteRange')}
        >
          {noteName(40 + octaveOffset * 12)}–{noteName(84 + octaveOffset * 12)}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={CONTROL_CLASS}
          aria-label={t('pitch.higherRange')}
          disabled={octaveOffset >= 2}
          onClick={() => onOctaveChange(octaveOffset + 1)}
        >
          <ArrowUpIcon />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={CONTROL_CLASS}
          aria-label={t('pitch.resetRange')}
          disabled={octaveOffset === 0}
          onClick={() => onOctaveChange(0)}
        >
          <RotateCcwIcon />
        </Button>
      </div>
    </div>
  );
}

export function PianoRoll({ series, reference, currentTimeSec, mode, scale = 1 }: PianoRollProps) {
  useTranslation();
  const [windowSec, setWindowSec] = useState(10);
  const [octaveOffset, setOctaveOffset] = useState(0);
  const { containerRef, canvasRef } = usePianoRollCanvas({
    series,
    reference,
    currentTimeSec,
    mode,
    windowSec,
    octaveOffset,
    scale,
  });

  return (
    <section
      data-piano-roll
      data-nav-passthrough
      aria-label={t('pitch.pianoRoll')}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-lg border border-white/15 bg-slate-950/85 text-white shadow-lg"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="text-sm font-medium">{t('pitch.pianoRoll')}</h2>
          {mode === 'karaoke' && (
            <ReferenceReading reference={reference} timeSec={currentTimeSec} />
          )}
        </div>
        <RollControls
          windowSec={windowSec}
          octaveOffset={octaveOffset}
          onWindowChange={setWindowSec}
          onOctaveChange={setOctaveOffset}
        />
      </div>
      <div ref={containerRef} className="relative min-h-24 flex-1">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block h-full w-full"
          aria-hidden="true"
        />
      </div>
      <div className="flex max-h-24 shrink-0 flex-wrap gap-x-6 gap-y-1 overflow-y-auto border-t border-white/10 px-3 py-1.5">
        {series.map((singer) => (
          <SingerReading key={singer.id} series={singer} />
        ))}
      </div>
      <p className="sr-only">{t('pitch.graphDescription')}</p>
    </section>
  );
}
