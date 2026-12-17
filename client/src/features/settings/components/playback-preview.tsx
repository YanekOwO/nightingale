import type { CSSProperties } from 'react';

import { t } from '@/i18n';

type PlaybackPreviewProps = {
  lyricsVerticalPosition: string;
  lyricsHorizontalPosition: string;
  lyricsScale: number;
  pitchGraphScale: number;
};

const gridBackground: CSSProperties = {
  containerType: 'size',
  backgroundColor: '#070b14',
  backgroundImage:
    'radial-gradient(circle at 50% 35%, rgb(37 99 235 / 0.2), transparent 45%), linear-gradient(rgb(255 255 255 / 0.06) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.06) 1px, transparent 1px)',
  backgroundSize: 'auto, 5% 8.89%, 5% 8.89%',
};

function horizontalClass(position: string): string {
  if (position === 'left') {
    return 'items-start text-left';
  }
  if (position === 'right') {
    return 'items-end text-right';
  }
  return 'items-center text-center';
}

function verticalClass(position: string): string {
  if (position === 'top') {
    return 'justify-start';
  }
  if (position === 'center') {
    return 'justify-center';
  }
  return 'justify-end';
}

export function PlaybackPreview({
  lyricsVerticalPosition,
  lyricsHorizontalPosition,
  lyricsScale,
  pitchGraphScale,
}: PlaybackPreviewProps) {
  return (
    <figure
      aria-label={t('settings.playbackPreview.playbackPreview')}
      className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 shadow-xl shadow-black/20"
      style={gridBackground}
    >
      <div className="absolute inset-x-[1.5%] top-[1.5%] z-20 flex items-start justify-between text-white">
        <div>
          <p className="leading-tight font-medium" style={{ fontSize: '2cqh' }}>
            Nightingale
          </p>
          <p className="text-white/65" style={{ fontSize: '1.45cqh' }}>
            {t('settings.playbackPreview.playbackPreview2')}
          </p>
          <p className="text-white/65" style={{ fontSize: '1.45cqh' }}>
            1:24 / 3:42
          </p>
        </div>
        <div className="flex flex-col items-end">
          <p className="text-white/80" style={{ fontSize: '1.65cqh' }}>
            8420
          </p>
          <p className="text-white/40" style={{ fontSize: '1.1cqh' }}>
            {t('settings.playbackPreview.micDefaultMN')}
          </p>
          <p className="text-white/40" style={{ fontSize: '1.1cqh' }}>
            {t('settings.playbackPreview.themeGridT')}
          </p>
        </div>
      </div>

      <div className="absolute inset-x-[2%] top-[17%] bottom-[29%] overflow-hidden rounded-sm border border-white/15 bg-slate-950/90">
        <svg
          viewBox="0 0 400 180"
          preserveAspectRatio="none"
          className="size-full"
          aria-hidden="true"
        >
          {Array.from({ length: 12 }, (_, note) => (
            <g key={note * 15}>
              <rect
                x="0"
                y={note * 15}
                width="26"
                height="14"
                fill={note % 3 === 0 ? '#334155' : '#e2e8f0'}
              />
              <path d={`M28 ${note * 15} H400`} stroke="rgb(255 255 255 / 0.12)" />
            </g>
          ))}
          <path
            d="M28 95 H120 V65 H220 V80 H320 V50 H400"
            fill="none"
            stroke="rgb(147 197 253 / 0.45)"
            strokeWidth="12"
          />
          <path
            d="M28 98 C60 85 90 110 120 80 S180 62 220 80 S245 82 255 80"
            fill="none"
            stroke="#fbbf24"
            strokeWidth={2 * pitchGraphScale}
          />
          <path d="M255 0 V180" stroke="white" strokeWidth="1" />
        </svg>
      </div>

      <div
        className={`pointer-events-none absolute inset-x-[3%] bottom-[2%] h-[24%] z-10 flex flex-col gap-[0.8cqh] overflow-hidden ${verticalClass(lyricsVerticalPosition)} ${horizontalClass(lyricsHorizontalPosition)}`}
      >
        <div
          className="max-w-[78%] rounded-[0.7cqh] bg-black/45 px-[1.1cqh] py-[0.7cqh] leading-tight font-bold text-white shadow-lg"
          style={{ fontSize: `${3.7037 * lyricsScale}cqh` }}
        >
          {t('settings.playbackPreview.singLikeNobodyIsListening')}
        </div>
        <div
          className="max-w-[78%] rounded-[0.5cqh] bg-black/30 px-[0.9cqh] py-[0.5cqh] leading-tight text-white/40"
          style={{ fontSize: `${2.2222 * lyricsScale}cqh` }}
        >
          {t('settings.playbackPreview.letTheMusicCarryYouHome')}
        </div>
      </div>
    </figure>
  );
}
