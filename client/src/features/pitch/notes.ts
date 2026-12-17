const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function freqToSemitone(hz: number): number {
  return 12 * Math.log2(hz / 440) + 69;
}

export function noteName(midi: number): string {
  const rounded = Math.round(midi);
  return `${NOTE_NAMES[((rounded % 12) + 12) % 12]}${Math.floor(rounded / 12) - 1}`;
}

export function pitchNote(hz: number): { midi: number; note: string; cents: number } {
  const semitone = freqToSemitone(hz);
  const midi = Math.round(semitone);
  return { midi, note: noteName(midi), cents: Math.round((semitone - midi) * 100) };
}
