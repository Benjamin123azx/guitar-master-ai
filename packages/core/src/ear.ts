/**
 * Gehörsträning: frågor som appen spelar upp och du svarar på.
 * Fyra lägen: intervall (avståndet mellan två toner), ackordtyp, skalsteg (vilken ton i tonarten)
 * och progression (vilken ackordföljd). Allt är rena tonhöjder (MIDI-nummer), så ljudmotorn kan spela dem.
 */
export type EarMode = 'interval' | 'chord' | 'degree' | 'progression';
/** Det som ska spelas: grupper av toner som låter samtidigt, i tur och ordning. */
export interface EarSound { midi: number[]; at: number; dur: number }
export interface EarQuestion { mode: EarMode; sounds: EarSound[]; answer: string; options: string[]; explain: string }

export const EAR_MODES: { id: EarMode; name: string; desc: string }[] = [
  { id: 'interval', name: 'Intervall', desc: 'Två toner efter varandra. Hur långt är det mellan dem? Varje intervall har en egen känsla, och att känna igen dem gör att du hittar melodier på gitarren.' },
  { id: 'chord', name: 'Ackordtyp', desc: 'Ett ackord, först alla toner samtidigt och sedan en i taget. Är det dur (glatt), moll (sorgset) eller något annat?' },
  { id: 'degree', name: 'Skalsteg', desc: 'Först en kort ackordföljd som visar var "hemma" är, sedan en ton. Vilket steg i skalan var tonen? Det här är grunden för att plocka solon på gehör.' },
  { id: 'progression', name: 'Progression', desc: 'Fyra ackord i rad. Vilken ackordföljd var det? Siffrorna (I, IV, V...) säger vilket steg i tonarten ackordet står på.' },
];

/** Intervall: halvtonssteg, namn och en känd melodi som börjar med intervallet, som minneshjälp. */
export const INTERVALS: { semis: number; name: string; hint: string; level: number }[] = [
  { semis: 1, name: 'Liten sekund', hint: 'Hajen (Jaws): "dum-dum".', level: 2 },
  { semis: 2, name: 'Stor sekund', hint: '"Ja, må hon leva": steget från "må" till "hon".', level: 1 },
  { semis: 3, name: 'Liten ters', hint: 'Moll-känsla. "Smoke on the Water" första steget.', level: 1 },
  { semis: 4, name: 'Stor ters', hint: 'Dur-känsla. "Oh when the saints".', level: 1 },
  { semis: 5, name: 'Kvart', hint: '"Here comes the bride" / bröllopsmarschen.', level: 1 },
  { semis: 6, name: 'Tritonus', hint: 'Spänt och olycksbådande. "The Simpsons" första två tonerna.', level: 2 },
  { semis: 7, name: 'Kvint', hint: 'Öppet och stort. "Star Wars" första hoppet. Samma som en power chord.', level: 1 },
  { semis: 8, name: 'Liten sext', hint: 'Vemodigt. "The Entertainer" första hoppet uppåt.', level: 2 },
  { semis: 9, name: 'Stor sext', hint: '"My Bonnie lies over the ocean".', level: 2 },
  { semis: 10, name: 'Liten septima', hint: '"Somewhere" (West Side Story). Bluesigt.', level: 3 },
  { semis: 11, name: 'Stor septima', hint: 'Nästan en oktav, drömskt. "Take on me" refrängens hopp.', level: 3 },
  { semis: 12, name: 'Oktav', hint: 'Samma ton högre upp. "Somewhere over the rainbow".', level: 1 },
];

export const CHORD_TYPES: { id: string; name: string; semis: number[]; hint: string; level: number }[] = [
  { id: 'dur', name: 'Dur', semis: [0, 4, 7], hint: 'Glatt och stabilt.', level: 1 },
  { id: 'moll', name: 'Moll', semis: [0, 3, 7], hint: 'Sorgset eller allvarligt.', level: 1 },
  { id: '7', name: 'Dominant 7 (7)', semis: [0, 4, 7, 10], hint: 'Bluesigt, vill gå vidare.', level: 2 },
  { id: 'maj7', name: 'Durseptim (maj7)', semis: [0, 4, 7, 11], hint: 'Mjukt och drömskt, soul och jazz.', level: 2 },
  { id: 'm7', name: 'Mollseptim (m7)', semis: [0, 3, 7, 10], hint: 'Mjuk moll, vanligt i funk och neo-soul.', level: 2 },
  { id: 'sus4', name: 'Sus4', semis: [0, 5, 7], hint: 'Svävande, varken dur eller moll, vill landa.', level: 2 },
  { id: 'dim', name: 'Förminskat (dim)', semis: [0, 3, 6], hint: 'Spänt och osäkert.', level: 3 },
  { id: 'aug', name: 'Förstärkt (aug, +)', semis: [0, 4, 8], hint: 'Konstigt och sökande, som en fråga.', level: 3 },
];

/** Skalsteg i dur. Namn med siffra och solmisation (do-re-mi) som många känner igen. */
export const DEGREES: { name: string; semis: number; level: number }[] = [
  { name: '1 (do)', semis: 0, level: 1 }, { name: '2 (re)', semis: 2, level: 2 }, { name: '3 (mi)', semis: 4, level: 1 },
  { name: '4 (fa)', semis: 5, level: 2 }, { name: '5 (so)', semis: 7, level: 1 }, { name: '6 (la)', semis: 9, level: 2 }, { name: '7 (ti)', semis: 11, level: 3 },
];

/** Progressioner som steg i durskalan. Moll-ackord har liten bokstav (vi = moll på sjätte steget). */
export const PROGRESSIONS: { id: string; steps: number[]; minor: boolean[]; hint: string; level: number }[] = [
  { id: 'I–IV–V–I', steps: [0, 5, 7, 0], minor: [false, false, false, false], hint: 'Den klassiska: rock, blues, country.', level: 1 },
  { id: 'I–V–vi–IV', steps: [0, 7, 9, 5], minor: [false, false, true, false], hint: 'Popens vanligaste följd ("fyra ackord-låten").', level: 1 },
  { id: 'I–vi–IV–V', steps: [0, 9, 5, 7], minor: [false, true, false, false], hint: '50-talsföljden, doo-wop.', level: 1 },
  { id: 'vi–IV–I–V', steps: [9, 5, 0, 7], minor: [true, false, false, false], hint: 'Samma ackord som I–V–vi–IV men börjar i moll.', level: 2 },
  { id: 'ii–V–I–I', steps: [2, 7, 0, 0], minor: [true, false, false, false], hint: 'Jazzens grundsten.', level: 2 },
  { id: 'I–IV–I–V', steps: [0, 5, 0, 7], minor: [false, false, false, false], hint: 'Folk och tidig rock.', level: 2 },
];

export type Rng = () => number;
const pick = <T,>(xs: T[], r: Rng) => xs[Math.floor(r() * xs.length) % xs.length];
const triad = (root: number, minor: boolean) => [root, root + (minor ? 3 : 4), root + 7];
/** Kadens I–IV–V–I i tonarten (grundton i MIDI), som visar var "hemma" är. */
export function cadence(key: number, start = 0): EarSound[] {
  return [0, 5, 7, 0].map((s, i) => ({ midi: [key - 12 + s, ...triad(key + s, false)], at: start + i * 0.7, dur: 0.65 }));
}

/** Gör en fråga. level 1–3 styr hur många svarsalternativ som är med. */
export function earQuestion(mode: EarMode, level = 1, r: Rng = Math.random): EarQuestion {
  if (mode === 'interval') {
    const pool = INTERVALS.filter((i) => i.level <= level); const it = pick(pool, r);
    const low = 52 + Math.floor(r() * 12);
    return { mode, answer: it.name, options: pool.map((i) => i.name), explain: `${it.name} = ${it.semis} halvtonssteg (${it.semis} band på samma sträng). ${it.hint}`,
      sounds: [{ midi: [low], at: 0, dur: 0.8 }, { midi: [low + it.semis], at: 0.9, dur: 0.8 }, { midi: [low, low + it.semis], at: 2, dur: 1.2 }] };
  }
  if (mode === 'chord') {
    const pool = CHORD_TYPES.filter((c) => c.level <= level); const c = pick(pool, r);
    const root = 48 + Math.floor(r() * 12); const notes = c.semis.map((s) => root + s);
    return { mode, answer: c.name, options: pool.map((x) => x.name), explain: `${c.name}: ${c.hint}`,
      sounds: [{ midi: notes, at: 0, dur: 1.4 }, ...notes.map((m, i) => ({ midi: [m], at: 1.6 + i * 0.45, dur: 0.5 }))] };
  }
  if (mode === 'degree') {
    const pool = DEGREES.filter((d) => d.level <= level); const d = pick(pool, r);
    const key = 57 + Math.floor(r() * 7); // A3–D#4
    return { mode, answer: d.name, options: pool.map((x) => x.name), explain: `Tonen var steg ${d.name}, ${d.semis} halvtonssteg över grundtonen.`,
      sounds: [...cadence(key), { midi: [key + 12 + d.semis], at: 3.4, dur: 1.2 }] };
  }
  const pool = PROGRESSIONS.filter((p) => p.level <= level); const p = pick(pool, r);
  const key = 52 + Math.floor(r() * 7);
  return { mode, answer: p.id, options: pool.map((x) => x.id), explain: `${p.id}: ${p.hint}`,
    sounds: p.steps.map((s, i) => ({ midi: [key - 12 + s, ...triad(key + s, p.minor[i])], at: i * 1.1, dur: 1 })) };
}

/** Nivå efter hur det gått: 85 % rätt på de senaste 20 frågorna låser upp nästa nivå. */
export function earLevel(history: boolean[], current: number): number {
  const last = history.slice(-20);
  if (last.length >= 20 && last.filter(Boolean).length / last.length >= 0.85) return Math.min(3, current + 1);
  return current;
}
