/** Import av solon: MIDI, text-tab, Guitar Pro (via alphaTab) och ljudfil (transkribering). */
import { parseMidi, parseTab, placeOnFretboard, tabToEvents, STANDARD, type MidiSong } from '@gma/core';
import { analyze } from './analyze';
import { audio } from '../audio/engine';

export interface SongNote { start: number; end: number; midi: number; string?: number; fret?: number; bend?: number; vibrato?: boolean; slide?: boolean; hammer?: boolean; pull?: boolean; velocity?: number; bar: number }
export interface Song { id: string; title: string; source: 'midi' | 'tab' | 'guitarpro' | 'transcription'; bpm: number; beatsPerBar: number; tuning: number[]; notes: SongNote[]; createdAt: string }

const barOf = (t: number, bpm: number, bpb: number) => Math.floor(t / ((60 / bpm) * bpb) + 1e-6);
function finish(title: string, source: Song['source'], bpm: number, notes: Omit<SongNote, 'bar'>[], tuning = STANDARD, beatsPerBar = 4, bars?: number[]): Song {
  const placed = notes.some((n) => n.string === undefined) ? placeOnFretboard(notes, tuning) : null;
  return {
    id: crypto.randomUUID(), title, source, bpm, beatsPerBar, tuning, createdAt: new Date().toISOString(),
    notes: notes.map((n, i) => ({ ...n, string: n.string ?? placed?.[i]?.string, fret: n.fret ?? placed?.[i]?.fret, bar: bars?.[i] ?? barOf(n.start, bpm, beatsPerBar) })),
  };
}

export function midiTracks(buf: ArrayBuffer): MidiSong { return parseMidi(buf) }
export function fromMidi(title: string, song: MidiSong, track: number | 'all'): Song {
  const ns = song.notes.filter((n) => (track === 'all' || n.track === track) && n.channel !== 9 && n.midi >= 40 && n.midi <= 90);
  // ta högsta tonen när flera startar samtidigt (melodin i ett solo)
  const mono = ns.filter((n, i) => !ns.some((o, j) => j !== i && Math.abs(o.start - n.start) < 0.02 && o.midi > n.midi));
  return finish(title, 'midi', song.bpm, mono.map((n) => ({ start: n.start, end: n.end, midi: n.midi, velocity: n.velocity / 127 })), STANDARD, song.timeSig[0]);
}
export function fromTab(title: string, text: string, bpm: number, notesPerBeat: number): Song {
  const tab = parseTab(text);
  // varje kolumn med en ton blir ett steg; tomma streck räknas inte
  const ev = tabToEvents(tab, STANDARD, bpm, 1);
  const cols = [...new Set(ev.map((e) => Math.round(e.start * 1000)))].sort((a, b) => a - b);
  const step = 60 / bpm / notesPerBeat;
  const notes = ev.map((e) => { const k = cols.indexOf(Math.round(e.start * 1000)); return { start: k * step, end: k * step + step * (e.vibrato || e.bend ? 3 : 1), midi: e.midi, string: e.string, fret: e.fret, bend: e.bend, vibrato: e.vibrato, slide: e.techniques.includes('slide'), hammer: e.techniques.includes('hammer'), pull: e.techniques.includes('pull') } });
  return finish(title, 'tab', bpm, notes);
}
export async function fromGuitarPro(title: string, buf: ArrayBuffer, trackIndex = 0): Promise<{ song: Song; tracks: string[] }> {
  const at = await import('@coderline/alphatab');
  const score = at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(buf));
  const tracks = score.tracks.map((t) => t.name || `Spår ${t.index + 1}`);
  const tr = score.tracks[trackIndex] ?? score.tracks[0]; const bpm = score.tempo || 120; const tick = 60 / bpm / 960;
  const notes: Omit<SongNote, 'bar'>[] = []; const bars: number[] = [];
  const staff = tr.staves[0];
  for (const bar of staff.bars) for (const voice of bar.voices.slice(0, 1)) for (const beat of voice.beats) for (const n of beat.notes) {
    if (n.isDead || n.isTieDestination) continue;
    const start = beat.absolutePlaybackStart * tick;
    notes.push({ start, end: start + beat.playbackDuration * tick, midi: n.realValue, string: n.isStringed ? n.string - 1 : undefined, fret: n.isStringed ? n.fret : undefined,
      bend: n.hasBend && n.maxBendPoint ? n.maxBendPoint.value / 2 : undefined, vibrato: n.vibrato !== 0, slide: n.slideOutType !== 0, hammer: n.isHammerPullDestination, velocity: undefined });
    bars.push(bar.index);
  }
  const tuning = staff.isStringed && staff.stringTuning?.tunings?.length ? [...staff.stringTuning.tunings].sort((a, b) => a - b) : STANDARD;
  const ts = score.masterBars[0]?.timeSignatureNumerator ?? 4;
  return { song: finish(title || score.title || 'Guitar Pro-fil', 'guitarpro', bpm, notes, tuning, ts, bars), tracks };
}
/** Ljud till tab: enstämmigt (en ton i taget). Ackord och flera instrument samtidigt går inte att transkribera tillförlitligt. */
export async function fromAudio(title: string, buf: ArrayBuffer, bpm: number): Promise<Song> {
  const decoded = await audio().decodeAudioData(buf.slice(0));
  const ch = decoded.getChannelData(0);
  const a = await analyze(ch, decoded.sampleRate, 0);
  const notes = a.notes.map((n) => ({ start: n.start, end: n.end, midi: n.midi, vibrato: n.technique.includes('vibrato'), bend: n.technique.includes('bend') ? Math.round((Math.max(...n.curve.map((c) => c.c)) - (n.curve[0]?.c ?? 0)) / 50) / 2 : undefined, slide: n.technique.includes('slide'), hammer: n.technique.includes('hammer'), pull: n.technique.includes('pull'), velocity: n.peakRms }));
  return finish(title, 'transcription', bpm, notes);
}
