import { freqToSemitone, noteName } from '@/features/pitch/notes';
import type {
  PianoRollSeries,
  PitchPoint,
  PitchReference,
  ReferenceNote,
  ReferencePitchTrack,
} from '@/features/pitch/types';

export type PianoRollFrame = {
  series: readonly PianoRollSeries[];
  reference: PitchReference;
  currentTimeSec: number;
  mode: 'karaoke' | 'standalone';
  windowSec: number;
  octaveOffset: number;
  scale: number;
};

type Layout = {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  low: number;
  high: number;
  rowHeight: number;
  startSec: number;
  endSec: number;
  playheadX: number;
  scale: number;
};

type Paint = { ctx: CanvasRenderingContext2D; layout: Layout };
type TraceStyle = { color: string; width: number; dashed: boolean };

const REFERENCE_COLOR = '#93c5fd';
const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

function makeLayout(width: number, height: number, frame: PianoRollFrame): Layout {
  const scale = Math.min(2.5, Math.max(0.5, Number.isFinite(frame.scale) ? frame.scale : 1));
  const left = Math.min(width * 0.2, 54 * scale);
  const right = width - 10;
  const top = 8;
  const bottom = height - 24;
  const fraction = frame.mode === 'karaoke' ? 0.6 : 1;
  const startSec = frame.currentTimeSec - frame.windowSec * fraction;
  const low = 40 + frame.octaveOffset * 12;
  const high = 84 + frame.octaveOffset * 12;
  return {
    width,
    height,
    left,
    right,
    top,
    bottom,
    low,
    high,
    rowHeight: (bottom - top) / (high - low + 1),
    startSec,
    endSec: startSec + frame.windowSec,
    playheadX: left + (right - left) * fraction,
    scale,
  };
}

function xAt(timeSec: number, layout: Layout): number {
  return (
    layout.left +
    ((timeSec - layout.startSec) / (layout.endSec - layout.startSec)) * (layout.right - layout.left)
  );
}

function yAt(semitone: number, layout: Layout): number {
  return layout.bottom - (semitone - layout.low + 0.5) * layout.rowHeight;
}

function drawKeys({ ctx, layout }: Paint): void {
  const { left, right, rowHeight } = layout;
  for (let note = layout.low; note <= layout.high; note++) {
    const y = yAt(note, layout) - rowHeight / 2;
    const black = BLACK_KEYS.has(note % 12);
    ctx.fillStyle = black ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.065)';
    ctx.fillRect(left, y, right - left, rowHeight);
    ctx.fillStyle = black ? '#1e293b' : '#e2e8f0';
    ctx.fillRect(0, y, left - 2, rowHeight - 0.5);
    ctx.strokeStyle = note % 12 === 0 ? 'rgba(148,163,184,0.35)' : 'rgba(148,163,184,0.08)';
    ctx.beginPath();
    ctx.moveTo(left, y + rowHeight);
    ctx.lineTo(right, y + rowHeight);
    ctx.stroke();
  }
}

function drawKeyLabels({ ctx, layout }: Paint): void {
  const { left, rowHeight, scale } = layout;
  const fontSize = Math.max(7, Math.min(12 * scale, rowHeight * 0.85));
  const octaveLabelsOnly = rowHeight < fontSize + 1;
  ctx.font = `500 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let note = layout.low; note <= layout.high; note++) {
    if (octaveLabelsOnly && note % 12 !== 0) {
      continue;
    }
    const y = yAt(note, layout);
    if (octaveLabelsOnly) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, y - fontSize / 2 - 1, left - 2, fontSize + 2);
    }
    ctx.fillStyle = BLACK_KEYS.has(note % 12) ? '#e2e8f0' : '#0f172a';
    ctx.fillText(noteName(note), left - 7, y);
  }
}

function drawTimeGrid({ ctx, layout }: Paint): void {
  const span = layout.endSec - layout.startSec;
  const step = span > 10 ? 5 : 1;
  ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (
    let sec = Math.max(0, Math.ceil(layout.startSec / step) * step);
    sec <= layout.endSec;
    sec += step
  ) {
    const x = xAt(sec, layout);
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.beginPath();
    ctx.moveTo(x, layout.top);
    ctx.lineTo(x, layout.bottom);
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(
      `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`,
      x,
      layout.bottom + 7,
    );
  }
}

function firstVisibleNote(notes: readonly ReferenceNote[], startSec: number): number {
  let low = 0;
  let high = notes.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (notes[middle].end < startSec) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

function drawNotes({ ctx, layout }: Paint, notes: readonly ReferenceNote[]): void {
  const start = firstVisibleNote(notes, layout.startSec);
  ctx.fillStyle = 'rgba(147,197,253,0.22)';
  ctx.strokeStyle = 'rgba(147,197,253,0.6)';
  ctx.lineWidth = 1;
  for (let index = start; index < notes.length; index++) {
    const note = notes[index];
    if (note.start > layout.endSec) {
      break;
    }
    const x = xAt(note.start, layout);
    const y = yAt(note.semitone, layout) - layout.rowHeight * 0.4;
    const width = Math.max(1, xAt(note.end, layout) - x);
    ctx.beginPath();
    ctx.roundRect(x, y, width, layout.rowHeight * 0.8, Math.min(3, layout.rowHeight * 0.2));
    ctx.fill();
    ctx.stroke();
  }
}

function tracePoint(point: PitchPoint, layout: Layout): { x: number; y: number } | null {
  if (
    point.hz === null ||
    point.hz <= 0 ||
    !Number.isFinite(point.hz) ||
    !Number.isFinite(point.timeSec)
  ) {
    return null;
  }
  return { x: xAt(point.timeSec, layout), y: yAt(freqToSemitone(point.hz), layout) };
}

function drawTrace(paint: Paint, points: readonly PitchPoint[], style: TraceStyle): void {
  const { ctx, layout } = paint;
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(style.dashed ? [3, 3] : []);
  ctx.beginPath();
  let previous: PitchPoint | null = null;
  for (const point of points) {
    if (point.timeSec < layout.startSec - 0.2 || point.timeSec > layout.endSec + 0.2) {
      continue;
    }
    const position = tracePoint(point, layout);
    if (position === null) {
      previous = null;
      continue;
    }
    const gap = previous === null ? Infinity : point.timeSec - previous.timeSec;
    const connected = gap >= 0 && gap <= 0.15;
    if (connected) {
      ctx.lineTo(position.x, position.y);
    } else {
      ctx.moveTo(position.x, position.y);
    }
    previous = point;
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function visibleReference(track: ReferencePitchTrack, layout: Layout): PitchPoint[] {
  const first = Math.max(0, Math.floor(layout.startSec / track.intervalSec) - 1);
  const end = Math.min(track.pitches.length, Math.ceil(layout.endSec / track.intervalSec) + 1);
  const points: PitchPoint[] = [];
  for (let index = first; index < end; index++) {
    points.push({ timeSec: index * track.intervalSec, hz: track.pitches[index] });
  }
  return points;
}

function drawCurrentPitch(paint: Paint, series: PianoRollSeries, timeSec: number): void {
  const hz = series.measurement?.hz ?? null;
  const position = tracePoint({ timeSec, hz }, paint.layout);
  if (position === null) {
    return;
  }
  const { ctx, layout } = paint;
  ctx.fillStyle = series.color;
  ctx.beginPath();
  ctx.arc(position.x, position.y, Math.max(2.5, 3 * layout.scale), 0, Math.PI * 2);
  ctx.fill();
}

function drawData(paint: Paint, frame: PianoRollFrame): void {
  const { ctx, layout } = paint;
  ctx.save();
  ctx.beginPath();
  ctx.rect(layout.left, layout.top, layout.right - layout.left, layout.bottom - layout.top);
  ctx.clip();
  if (frame.reference.status === 'available') {
    drawNotes(paint, frame.reference.notes);
    drawTrace(paint, visibleReference(frame.reference.track, layout), {
      color: REFERENCE_COLOR,
      width: Math.max(1, layout.scale),
      dashed: true,
    });
  }
  for (const series of frame.series) {
    drawTrace(paint, series.points, {
      color: series.color,
      width: Math.max(1.5, 2 * layout.scale),
      dashed: false,
    });
    drawCurrentPitch(paint, series, frame.currentTimeSec);
  }
  ctx.restore();
}

export function renderPianoRoll(
  canvas: HTMLCanvasElement,
  size: { width: number; height: number },
  frame: PianoRollFrame,
): void {
  const { width, height } = size;
  if (!canRender(size, frame)) {
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const layout = makeLayout(width, height, frame);
  const paint = { ctx, layout };
  drawKeys(paint);
  drawKeyLabels(paint);
  drawTimeGrid(paint);
  drawData(paint, frame);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(layout.playheadX, layout.top);
  ctx.lineTo(layout.playheadX, layout.bottom);
  ctx.stroke();
}

function canRender(size: { width: number; height: number }, frame: PianoRollFrame): boolean {
  const finite = [
    size.width,
    size.height,
    frame.currentTimeSec,
    frame.windowSec,
    frame.octaveOffset,
  ].every(Number.isFinite);
  return finite && size.width >= 80 && size.height >= 80 && frame.windowSec > 0;
}
