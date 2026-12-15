/** Läser standard-MIDI-filer (format 0 och 1) till en lista med toner i sekunder. */
export interface MidiNote { start: number; end: number; midi: number; velocity: number; channel: number; track: number }
export interface MidiSong { notes: MidiNote[]; bpm: number; ppq: number; timeSig: [number, number]; trackNames: string[]; duration: number }

export function parseMidi(buf: ArrayBuffer | Uint8Array): MidiSong {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let p = 0;
  const u32 = () => { const v = (b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]; p += 4; return v >>> 0 };
  const u16 = () => { const v = (b[p] << 8) | b[p + 1]; p += 2; return v };
  const str = (n: number) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(b[p + i]); p += n; return s };
  const vlq = () => { let v = 0; for (;;) { const c = b[p++]; v = (v << 7) | (c & 0x7f); if (!(c & 0x80)) return v } };
  if (str(4) !== 'MThd') throw new Error('Inte en MIDI-fil (MThd saknas).');
  const hl = u32(); const format = u16(); const ntr = u16(); const div = u16(); p += hl - 6;
  if (div & 0x8000) throw new Error('SMPTE-tidskod stöds inte.');
  if (format > 1) throw new Error('MIDI format 2 stöds inte.');
  const ppq = div;
  type Ev = { tick: number; type: 'on' | 'off' | 'tempo'; midi?: number; vel?: number; ch?: number; tr: number; us?: number };
  const evs: Ev[] = []; const trackNames: string[] = []; let timeSig: [number, number] = [4, 4];
  for (let t = 0; t < ntr; t++) {
    if (str(4) !== 'MTrk') throw new Error('Trasigt spår i MIDI-filen.');
    const len = u32(); const end = p + len; let tick = 0; let status = 0; trackNames[t] = '';
    while (p < end) {
      tick += vlq();
      let st = b[p];
      if (st & 0x80) { p++; if (st < 0xf0) status = st } else st = status;
      if (st === 0xff) {
        const type = b[p++]; const l = vlq();
        if (type === 0x51) evs.push({ tick, type: 'tempo', us: (b[p] << 16) | (b[p + 1] << 8) | b[p + 2], tr: t });
        else if (type === 0x58) timeSig = [b[p], 2 ** b[p + 1]];
        else if (type === 0x03) { const s0 = p; trackNames[t] = str(l); p = s0 }
        p += l;
      } else if (st === 0xf0 || st === 0xf7) { p += vlq() }
      else {
        const kind = st & 0xf0, ch = st & 0x0f;
        const d1 = b[p++]; const d2 = kind === 0xc0 || kind === 0xd0 ? 0 : b[p++];
        if (kind === 0x90 && d2 > 0) evs.push({ tick, type: 'on', midi: d1, vel: d2, ch, tr: t });
        else if (kind === 0x80 || (kind === 0x90 && d2 === 0)) evs.push({ tick, type: 'off', midi: d1, ch, tr: t });
      }
    }
    p = end;
  }
  evs.sort((a, c) => a.tick - c.tick || (a.type === 'tempo' ? -1 : 0));
  // tick -> sekunder med tempokarta
  let us = 500000, lastTick = 0, lastSec = 0; let firstTempo = 0;
  const sec = (tick: number) => lastSec + ((tick - lastTick) * us) / ppq / 1e6;
  const open = new Map<string, { start: number; vel: number }>(); const notes: MidiNote[] = [];
  for (const e of evs) {
    if (e.type === 'tempo') { lastSec = sec(e.tick); lastTick = e.tick; us = e.us!; if (!firstTempo) firstTempo = e.us!; continue }
    const k = `${e.tr}:${e.ch}:${e.midi}`; const s = sec(e.tick);
    if (e.type === 'on') { if (open.has(k)) { const o = open.get(k)!; notes.push({ start: o.start, end: s, midi: e.midi!, velocity: o.vel, channel: e.ch!, track: e.tr }) } open.set(k, { start: s, vel: e.vel! }) }
    else if (open.has(k)) { const o = open.get(k)!; open.delete(k); notes.push({ start: o.start, end: s, midi: e.midi!, velocity: o.vel, channel: e.ch!, track: e.tr }) }
  }
  notes.sort((a, c) => a.start - c.start || a.midi - c.midi);
  const bpm = Math.round((60e6 / (firstTempo || 500000)) * 100) / 100;
  return { notes, bpm, ppq, timeSig, trackNames, duration: notes.reduce((m, n) => Math.max(m, n.end), 0) };
}
