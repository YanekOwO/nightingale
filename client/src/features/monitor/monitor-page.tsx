import { ArrowLeftIcon, MicIcon, PlayIcon, SquareIcon, Trash2Icon } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router';

import { useMicDevicesQuery, type MicDevice } from '@/features/microphone/queries/use-mic-devices';
import { PianoRoll } from '@/features/pitch/piano-roll';
import type { PitchReference } from '@/features/pitch/types';
import { t, useTranslation } from '@/i18n';
import { Button } from '@/shared/components/ui/button';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { useConfig } from '@/shared/config/use-config';

import { useMonitorNavigation } from './use-monitor-navigation';
import { useVocalMonitor } from './use-vocal-monitor';

const DEFAULT_MIC = '__default__';
const NO_REFERENCE: PitchReference = { status: 'unavailable' };

type Monitor = ReturnType<typeof useVocalMonitor>;

function MonitorMicrophone({
  monitor,
  devices,
}: {
  monitor: Monitor;
  devices: readonly MicDevice[];
}) {
  const selectedMissing =
    monitor.selectedMicId !== null &&
    !devices.some((device) => device.deviceId === monitor.selectedMicId);
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <Label htmlFor="monitor-microphone">{t('settings.microphoneSettings.microphone')}</Label>
      <Select
        value={monitor.selectedMicId ?? DEFAULT_MIC}
        onValueChange={(value) => monitor.selectMic(value === DEFAULT_MIC ? null : value)}
      >
        <SelectTrigger id="monitor-microphone" className="h-9 w-full max-w-80">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_MIC}>{t('settings.microphone.default')}</SelectItem>
          {devices.map((device) => (
            <SelectItem key={device.deviceId} value={device.deviceId}>
              {device.label}
            </SelectItem>
          ))}
          {selectedMissing && monitor.selectedMicId !== null && (
            <SelectItem value={monitor.selectedMicId}>
              {t('settings.microphone.selected', { id: monitor.selectedMicId })}
            </SelectItem>
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

function MonitorActions({ monitor }: { monitor: Monitor }) {
  const shouldRetry = monitor.error !== null || monitor.noSignal;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {monitor.running && (
        <Button type="button" variant="outline" onClick={monitor.stop}>
          <SquareIcon />
          {t('monitor.stop')}
        </Button>
      )}
      {(!monitor.running || shouldRetry) && (
        <Button type="button" onClick={monitor.start}>
          <PlayIcon />
          {t(shouldRetry ? 'common.actions.retry' : 'monitor.start')}
        </Button>
      )}
      <Button type="button" variant="outline" onClick={monitor.clear}>
        <Trash2Icon />
        {t('monitor.clear')}
      </Button>
    </div>
  );
}

function MonitorStatus({ monitor }: { monitor: Monitor }) {
  if (monitor.error !== null) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t('monitor.captureError', { error: monitor.error })}
      </p>
    );
  }
  if (monitor.noSignal) {
    return <output className="text-sm text-muted-foreground">{t('monitor.noSignal')}</output>;
  }
  const key = monitor.running ? 'monitor.starting' : 'monitor.stopped';
  return (
    <output className="text-sm text-muted-foreground">
      {t(monitor.active ? 'monitor.listening' : key)}
    </output>
  );
}

export function MonitorPage() {
  useTranslation();
  const navigate = useNavigate();
  const { data: config } = useConfig();
  const monitor = useVocalMonitor(config?.preferred_mic ?? null);
  const devices = useMicDevicesQuery(undefined, true, config?.combine_multi_channel ?? true);
  const back = useCallback(() => {
    void navigate('/');
  }, [navigate]);
  const { containerRef, onFocusCapture } = useMonitorNavigation(back);
  const { refetch } = devices;

  useEffect(() => {
    if (monitor.active) {
      void refetch();
    }
  }, [monitor.active, refetch]);

  return (
    <div
      ref={containerRef}
      onFocusCapture={onFocusCapture}
      className="flex h-[calc(100svh-var(--titlebar-offset,0px))] min-h-0 flex-col gap-3 overflow-auto bg-background p-3 text-foreground sm:p-5"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={back}>
          <ArrowLeftIcon />
          {t('monitor.backToLibrary')}
        </Button>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <MicIcon className="size-5" />
          {t('monitor.title')}
        </h1>
      </header>
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <MonitorMicrophone monitor={monitor} devices={devices.data} />
        <MonitorActions monitor={monitor} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <MonitorStatus monitor={monitor} />
        {devices.isError && (
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
            {t('settings.microphoneSettings.retryMicrophoneDiscovery')}
          </Button>
        )}
      </div>
      <div className="min-h-64 flex-1 overflow-hidden rounded-lg border bg-black">
        <PianoRoll
          mode="standalone"
          reference={NO_REFERENCE}
          currentTimeSec={monitor.timeSec}
          series={[
            {
              id: 'monitor',
              label: t('monitor.yourVoice'),
              color: '#67e8f9',
              points: monitor.points,
              measurement: monitor.measurement,
            },
          ]}
        />
      </div>
    </div>
  );
}
