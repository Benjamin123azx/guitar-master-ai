/**
 * Läser vanlig text-tab (ASCII-tab) som folk skriver själva:
 *   e|-----5-8-|
 *   B|---5-----|
 * Tecken som stöds: siffror (band), h (hammer-on), p (pull-off), b (bend), r (släpp), / \ (slide), ~ (vibrato), x (död ton), | (taktstreck).
 */
export interface TabNote { col: number; bar: number; string: number; fret: number; techniques: string[]; dead?: boolean; bend?: number }
export interface TabSong { notes: TabNote[]; columns: number; bars: number; strings: number }

const STRING_LINE = /^\s*([A-Ga-g][#b]?)?\s*[|:]?([-0-9hpbr/\\~x|()\s.*]+)$/;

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
