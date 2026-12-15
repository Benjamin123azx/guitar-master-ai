/**
 * Läser vanlig text-tab (ASCII-tab) som folk skriver själva:
 *   e|-----5-8-|
 *   B|---5-----|
 * Tecken som stöds: siffror (band), t (tapping med högerhanden), h (hammer-on), p (pull-off), b (bend), r (släpp), / \ (slide), ~ (vibrato), x (död ton), | (taktstreck).
 */
export interface TabNote { col: number; bar: number; string: number; fret: number; techniques: string[]; dead?: boolean; bend?: number }
export interface TabSong { notes: TabNote[]; columns: number; bars: number; strings: number }

const STRING_LINE = /^\s*([A-Ga-g][#b]?)?\s*[|:]?([-0-9hpbrt/\\~x|()\s.*]+)$/;

export function parseTab(text: string, strings = 6): TabSong {
  const lines = text.split(/\r?\n/);
  const blocks: string[][] = []; let cur: string[] = [];
  for (const l of lines) {
    const m = STRING_LINE.exec(l);
    if (m && /-/.test(l) && (l.match(/-/g)!.length >= 3)) { cur.push(m[2].replace(/\s+$/, '')); if (cur.length === strings) { blocks.push(cur); cur = [] } }
    else if (cur.length) { if (cur.length >= 4) blocks.push(cur); cur = [] }
  }
  if (cur.length >= 4) blocks.push(cur);
  if (!blocks.length) throw new Error('Hittade ingen tab. Varje sträng ska stå på en egen rad med bindestreck, t.ex. "e|---5---|".');
  const notes: TabNote[] = []; let colBase = 0; let barBase = 0;
  for (const blk of blocks) {
    const n = blk.length;
    const width = Math.max(...blk.map((x) => x.length));
    // tab skrivs med höga e överst; vi använder sträng 0 = tjockaste
    let bar = 0; let col = 0;
    for (let x = 0; x < width; x++) {
      if (blk.some((r) => r[x] === '|')) { if (x > 0 && x < width - 1) bar++; continue }
      let any = false;
      for (let r = 0; r < n; r++) {
        const line = blk[r]; const ch = line[x];
        if (ch === undefined) continue;
        if (/[0-9]/.test(ch) && !/[0-9]/.test(line[x - 1] ?? '') && !/[br]/.test(line[x - 1] ?? '')) {
          let y = x; let num = ''; while (/[0-9]/.test(line[y] ?? '')) num += line[y++];
          const tech: string[] = []; let bend: number | undefined;
          const after = line[y], before = line[x - 1];
          if (after === 'b') { tech.push('bend'); const nm = /^b\(?([0-9]+)/.exec(line.slice(y)); bend = nm ? Number(nm[1]) - Number(num) : 2 }
          if (after === '~' || line.slice(y, y + 2) === '~~') tech.push('vibrato');
          if (after === 't') tech.push('tap');
          if (before === 'h') tech.push('hammer'); if (before === 'p') tech.push('pull');
          if (before === '/' || before === '\\') tech.push('slide');
          notes.push({ col: colBase + col, bar: barBase + bar, string: n - 1 - r + (strings - n), fret: Number(num), techniques: tech, bend });
          any = true;
        } else if (ch === 'x' || ch === 'X') {
          notes.push({ col: colBase + col, bar: barBase + bar, string: n - 1 - r + (strings - n), fret: 0, techniques: ['dead'], dead: true }); any = true;
        }
      }
      if (any || blk.some((r) => r[x] === '-')) col++;
    }
    colBase += col; barBase += bar + 1;
  }
  return { notes, columns: colBase, bars: barBase, strings };
}

/** Omvandlar tab till tidsatta toner. Varje kolumn tolkas som en sextondel om inget annat anges. */
export function tabToEvents(song: TabSong, tuning: number[], bpm: number, colsPerBeat = 4) {
  const dt = 60 / bpm / colsPerBeat;
  return song.notes.filter((n) => !n.dead).map((n) => ({
    start: n.col * dt, end: n.col * dt + dt * 2, midi: tuning[n.string] + n.fret, string: n.string, fret: n.fret,
    bend: n.bend, vibrato: n.techniques.includes('vibrato'), bar: n.bar, techniques: n.techniques,
  }));
}
/** Skriver tab-text från sträng/band-par (för transkribering). */
export function writeTab(items: { string: number; fret: number }[], strings = 6, names = ['E', 'A', 'D', 'G', 'B', 'e'], perBar = 8): string {
  const rows = names.map((nm) => [nm.padEnd(1) + '|']);
  items.forEach((it, i) => {
    for (let s = 0; s < strings; s++) {
      const cell = s === it.string ? String(it.fret) : '';
      rows[s].push(cell.padEnd(String(it.fret).length, '-') + '-');
    }
    if ((i + 1) % perBar === 0) rows.forEach((r) => r.push('|'));
  });
  return rows.reverse().map((r) => r.join('')).join('\n');
}

const TAB_STRINGS = ['e', 'B', 'G', 'D', 'A', 'E'];
/**
 * Bygger rätt linjerad tab från en kort beskrivning, så att kolumnerna alltid stämmer.
 * tabFrom('E5 A7 D7h9 | G7b9+B8') ger sex rader. '+' = samtidigt, '|' = taktstreck.
 */
export function tabFrom(seq: string): string {
  const cols = seq.trim().split(/\s+/).map((c) => {
    if (c === '|') return null;
    const o: Record<string, string> = {};
    for (const n of c.split('+')) { if (!TAB_STRINGS.includes(n[0])) throw new Error(`Okänd sträng i "${c}"`); o[n[0]] = n.slice(1) }
    return o;
  });
  return TAB_STRINGS.map((s) => s + '|' + cols.map((c) => {
    if (!c) return '|';
    const w = Math.max(...Object.values(c).map((v) => v.length)) + 1; const v = c[s] ?? '';
    return '-' + v + '-'.repeat(w - v.length);
  }).join('') + '|').join('\n');
}

/** Fyller ut en tab som bara visar några strängar till alla sex, så att strängarna hamnar rätt. */
export function padTab(tab: string): string {
  const lines = tab.split('\n'); const by = new Map<string, string>();
  for (const l of lines) { const m = /^([eBGDAE])\|/.exec(l); if (!m) return tab; by.set(m[1], l) }
  if (by.size === 6 || by.size === 0) return tab;
  const width = Math.max(...lines.map((l) => l.length));
  return TAB_STRINGS.map((s) => by.get(s) ?? s + '|' + '-'.repeat(width - 3) + '|').join('\n');
}
