/**
 * Teknikträning (modul 4) och John Mayer Master Mode (modul 7).
 * Varje övning är exakt: vad du spelar (egen tab), hur länge, vilket tempo och när du är klar.
 * BPM = slag per minut, alltså hur många klick metronomen ger per minut.
 */
import PROGRAM from './program.json';
import { assignFingers, type Voicing } from './chords';
import { padTab } from './tab';
import { MORE } from './exercises2';

export type Metric = 'precision' | 'clean' | 'timing' | 'dynamics' | 'technique' | 'vibrato' | 'bend' | 'muting';
export interface Exercise {
  id: string; area: string; name: string; what: string; tab: string;
  startBpm: number; targetBpm: number; /** antal toner per klick: 1 fjärdedel, 2 åttondelar, 3 trioler, 4 sextondelar */ notesPerBeat: number;
  minutes: number; steps: string[]; doneWhen: string; metrics: Metric[]; level: 1 | 2 | 3;
  bendTarget?: number;
  /** Ackord som övningen använder (namn i CHORD_SHAPES). */ chords?: string[];
  /** Annan del av appen som övningen görs i, t.ex. /gehor. */ tool?: string;
  /** Tidtagare i sekunder (t.ex. byten på en minut). */ timer?: number;
  source?: string;
}
/** Guidad övning = ingen automatisk analys (ackord, rytm, gehör). Du följer stegen och bockar av. */
export const isGuided = (e: Exercise) => e.metrics.length === 0;
export interface Area { id: string; name: string; desc: string; group: 'teknik' | 'program'; levels?: string }
const TECH_AREAS: Omit<Area, 'group'>[] = [
  { id: 'alternate', name: 'Alternate picking', desc: 'Varannan ton nedslag, varannan uppslag. Grunden för snabba, jämna melodier.' },
  { id: 'economy', name: 'Economy picking', desc: 'Plektrumet fortsätter i samma riktning när du byter sträng, så handen rör sig mindre.' },
  { id: 'sweep', name: 'Sweep picking', desc: 'Ett enda långt drag över flera strängar där varje ton spelas för sig, som ett ackord ton för ton.' },
  { id: 'hybrid', name: 'Hybrid picking', desc: 'Plektrum plus långfinger och ringfinger. Country, funk och Mayer-dubbelgrepp.' },
  { id: 'fingerstyle', name: 'Fingerstyle', desc: 'Tummen spelar bas, fingrarna melodi och ackord. Mayers akustiska stil.' },
  { id: 'legato', name: 'Legato', desc: 'Många toner med få anslag: hammer-ons och pull-offs i följd. Mjukt och flytande.' },
  { id: 'hammer', name: 'Hammer-ons', desc: 'Slå ner ett finger på strängen så att en ny ton låter utan att du slår an igen.' },
  { id: 'pull', name: 'Pull-offs', desc: 'Dra av fingret lite snett nedåt så att strängen knäpps och tonen under låter.' },
  { id: 'slide', name: 'Slides', desc: 'Glid med fingret längs strängen till en ny ton medan den fortsätter låta.' },
  { id: 'vibrato', name: 'Vibrato', desc: 'Få tonen att gunga lite upp och ner i tonhöjd. Gör en ton levande och personlig.' },
  { id: 'bending', name: 'Bending', desc: 'Tryck strängen åt sidan så att tonen stiger till en bestämd ton, oftast ett helt tonsteg.' },
  { id: 'skipping', name: 'String skipping', desc: 'Hoppa över en sträng mellan tonerna. Ger stora intervall och moderna linjer.' },
];
export const AREAS: Area[] = [
  ...TECH_AREAS.map((a) => ({ ...a, group: 'teknik' as const })),
  ...PROGRAM.modules.map((m) => ({ id: m.id, name: m.name, desc: m.desc, levels: m.levels, group: 'program' as const })),
];

const E = (x: Exercise) => x;
const BASE: Exercise[] = [
  E({ id: 'alt-1', area: 'alternate', name: 'Kromatisk spindel 1-2-3-4', level: 1, what: 'Fyra fingrar, ett band var, upp över alla strängar och ner igen.',
    tab: 'e|-----------------------5-6-7-8-|\nB|-----------------5-6-7-8-------|\nG|-----------5-6-7-8-------------|\nD|-----5-6-7-8-------------------|\nA|-5-6-7-8-----------------------|\nE|-------------------------------|',
    startBpm: 60, targetBpm: 120, notesPerBeat: 2, minutes: 5, metrics: ['timing', 'clean', 'muting'],
    steps: ['Ställ metronomen på 60 BPM (60 klick per minut).', 'Spela två toner per klick: ned, upp, ned, upp.', 'Håll fingrarna nära strängarna, lyft max 1 cm.', 'Spela 2 minuter, vila 30 s, upprepa.', 'När det är rent tre gånger i rad: höj 5 BPM.'],
    doneWhen: 'Du spelar det rent på 120 BPM i åttondelar utan att tonerna surrar.' }),
  E({ id: 'alt-2', area: 'alternate', name: 'Pentatoniska i sextondelar', level: 2, what: 'A-moll pentatoniskt läge 1, fyra toner per klick.',
    tab: 'e|-----------------------5-8-|\nB|-------------------5-8-----|\nG|---------------5-7---------|\nD|-----------5-7-------------|\nA|-------5-7-----------------|\nE|-5-8-----------------------|',
    startBpm: 60, targetBpm: 110, notesPerBeat: 4, minutes: 6, metrics: ['timing', 'precision', 'dynamics'],
    steps: ['60 BPM, fyra toner per klick (sextondelar).', 'Accentuera (spela lite starkare) första tonen på varje klick.', 'Spela upp och ner utan paus i 90 sekunder.', 'Höj 4 BPM när coachen säger att timingen är stabil.'],
    doneWhen: 'Stabil timing (spridning under 15 ms) på 110 BPM.' }),
  E({ id: 'eco-1', area: 'economy', name: 'Tre toner per sträng, economy', level: 2, what: 'G-dur tre toner per sträng. Vid strängbyte uppåt fortsätter nedslaget till nästa sträng.',
    tab: 'G|-------------------4-5-7-|\nD|-------------4-5-7-------|\nA|-------3-5-7-------------|\nE|-3-5-7-------------------|',
    startBpm: 60, targetBpm: 100, notesPerBeat: 3, minutes: 5, metrics: ['timing', 'clean'],
    steps: ['Anslag: ned-upp-NED | NED-upp-ned... sista och första tonen vid strängbyte går i samma riktning.', 'Tre toner per klick (trioler): "ett-o-ch, två-o-ch".', 'Låt plektrumet "falla" igenom till nästa sträng.'],
    doneWhen: 'Jämn volym på alla toner i 100 BPM.' }),
  E({ id: 'sweep-1', area: 'sweep', name: 'Tresträngs-sweep A-moll', level: 3, what: 'A-moll arpeggio över G, B och e-strängen.',
    tab: 'e|-------8-12-8-------|\nB|-----10--------10---|\nG|-9h10-------------9-|',
    startBpm: 50, targetBpm: 100, notesPerBeat: 4, minutes: 6, metrics: ['clean', 'muting', 'timing'],
    steps: ['Plektrumet går i ett nedåtdrag G-B-e, uppåtdrag tillbaka.', 'Lyft varje finger så fort tonen spelats, annars ringer tonerna ihop som ett ackord.', 'Börja på 50 BPM, fyra toner per klick.', 'Lyssna: varje ton ska höras för sig.'],
    doneWhen: 'Coachen säger "rent mellan tonerna" på 100 BPM.' }),
  E({ id: 'hyb-1', area: 'hybrid', name: 'Plektrum + långfinger', level: 2, what: 'Bas med plektrum, högre sträng med långfingret samtidigt eller efteråt.',
    tab: 'G|---2-----2-----4-----4---|\nD|-------------------------|\nA|-0-----0-----2-----2-----|',
    startBpm: 60, targetBpm: 110, notesPerBeat: 2, minutes: 5, metrics: ['timing', 'dynamics'],
    steps: ['Plektrum på A-strängen, långfinger (m) på G-strängen.', 'Varje m-ton ska låta lika starkt som plektrumtonen.', 'Spela 2 minuter, sedan med dubbelgrepp (båda samtidigt).'],
    doneWhen: 'Jämna nivåer (skillnad under 3 dB) i 110 BPM.' }),
  E({ id: 'fs-1', area: 'fingerstyle', name: 'Travis-mönster på C', level: 2, what: 'Tummen växlar mellan två bassträngar, fingrarna spelar mellan.',
    tab: 'e|-----0-------0---|\nB|-------1-------1-|\nG|---------0-------|\nD|---2-------2-----|\nA|-3-------3-------|\nE|-----------------|',
    startBpm: 60, targetBpm: 100, notesPerBeat: 2, minutes: 8, metrics: ['timing', 'dynamics'],
    steps: ['Håll ett C-ackord.', 'Tummen (T) spelar A- och D-strängen på varje klick.', 'Pekfinger på G, långfinger på B, ringfinger på e mellan klicken.', 'Tummen ska aldrig tappa takten, även om fingrarna missar.'],
    doneWhen: 'Mönstret går av sig självt medan du byter till G och Am.' }),
  E({ id: 'leg-1', area: 'legato', name: 'Legatotrill och tre toner', level: 2, what: 'Ett anslag, sedan bara hammer-ons och pull-offs.',
    tab: 'e|-5h7h8p7p5--------------|\nB|-----------5h6h8p6p5-----|',
    startBpm: 60, targetBpm: 110, notesPerBeat: 4, minutes: 5, metrics: ['dynamics', 'clean', 'technique'],
    steps: ['Slå an bara första tonen på varje sträng.', 'Varje hammer-on ska låta lika starkt som anslaget.', 'Dämpa de andra strängarna med handflatan och lediga fingrar.'],
    doneWhen: 'Alla toner lika starka (coachens dynamik under 4 dB spridning).' }),
  E({ id: 'ham-1', area: 'hammer', name: 'Hammer-on 5h7', level: 1, what: 'Pekfinger på band 5, slå ner ringfingret på band 7.',
    tab: 'G|-5h7---5h7---5h7---5h7---|', startBpm: 60, targetBpm: 100, notesPerBeat: 2, minutes: 4, metrics: ['technique', 'dynamics'],
    steps: ['Slå an band 5 med plektrum.', 'Slå ner ringfingret snabbt och bestämt precis bakom band 7.', 'Den andra tonen ska låta nästan lika starkt.'],
    doneWhen: 'Coachen känner igen varje hammer-on.' }),
  E({ id: 'pull-1', area: 'pull', name: 'Pull-off 7p5', level: 1, what: 'Håll båda fingrarna, dra av ringfingret nedåt.',
    tab: 'B|-7p5---7p5---7p5---7p5---|', startBpm: 60, targetBpm: 100, notesPerBeat: 2, minutes: 4, metrics: ['technique', 'dynamics'],
    steps: ['Ha pekfingret redo på band 5 innan du spelar.', 'Slå an band 7, dra sedan av ringfingret lite nedåt mot golvet, som en liten knäpp.'],
    doneWhen: 'Den andra tonen hörs tydligt varje gång.' }),
  E({ id: 'slide-1', area: 'slide', name: 'Slide 5/7 och tillbaka', level: 1, what: 'Glid mellan band 5 och 7 utan att släppa trycket.',
    tab: 'G|-5/7\\5---5/7\\5---|', startBpm: 60, targetBpm: 90, notesPerBeat: 2, minutes: 4, metrics: ['technique'],
    steps: ['Slå an band 5.', 'Behåll samma tryck och glid till band 7, sedan tillbaka.', 'Stanna exakt på bandet, inte efter.'],
    doneWhen: 'Coachen hittar en slide i varje rörelse.' }),
  E({ id: 'vib-1', area: 'vibrato', name: 'Handledsvibrato', level: 2, what: 'Lång ton med jämnt vibrato, som Mayer och B.B. King.',
    tab: 'B|-8~~~~~~~~-----|', startBpm: 80, targetBpm: 80, notesPerBeat: 1, minutes: 5, metrics: ['vibrato'],
    steps: ['Ringfinger på B-strängen band 8, med lång- och pekfinger bakom som stöd.', 'Tummen över halsen, rotera handleden som när du vrider ett dörrhandtag.', 'Två svängningar per klick på 80 BPM (ungefär 5,3 svängningar per sekund).', 'Håll tonen 4 klick, vila 4.'],
    doneWhen: 'Coachen säger att hastigheten sitter och bredden är 30–80 cent.' }),
  E({ id: 'bend-1', area: 'bending', name: 'Helt tonsteg-bend med kontroll', level: 2, what: 'Bend band 7 på G-strängen tills det låter som band 9.', bendTarget: 2,
    tab: 'G|-9---7b9---7b9r7--|', startBpm: 60, targetBpm: 60, notesPerBeat: 1, minutes: 6, metrics: ['bend'],
    steps: ['Spela band 9 först och lyssna på målet.', 'Ringfinger på band 7, lång- och pekfinger bakom som hjälp.', 'Tryck uppåt (mot taket) tills tonen låter som band 9.', 'Håll den, släpp sedan tillbaka (r = release).'],
    doneWhen: 'Coachen säger "Bendarna når rätt ton" fem gånger i rad.' }),
  E({ id: 'bend-2', area: 'bending', name: 'Halvt tonsteg och förbend', level: 3, what: 'Halvt steg (en halvton) och bend innan anslaget.', bendTarget: 1,
    tab: 'B|-8b9---8b9r8---(8b10)r8--|', startBpm: 60, targetBpm: 60, notesPerBeat: 1, minutes: 5, metrics: ['bend'],
    steps: ['Halvt steg kräver mindre rörelse än du tror. Spela band 9 som referens.', 'Förbend: tryck upp strängen tyst, slå an, släpp långsamt ner.'],
    doneWhen: 'Fel under 20 cent på båda typerna.' }),
  E({ id: 'skip-1', area: 'skipping', name: 'Oktaver med hopp', level: 2, what: 'Hoppa över en sträng mellan oktaverna.',
    tab: 'D|---7-----9-----10----|\nA|---------------------|\nE|-5-----7-----8-------|', startBpm: 60, targetBpm: 110, notesPerBeat: 2, minutes: 5, metrics: ['muting', 'timing'],
    steps: ['Pekfinger på E-strängen, ringfinger två band högre på D-strängen.', 'Pekfingrets undersida dämpar A-strängen.', 'Alternate picking: ned på E, upp på D.'],
    doneWhen: 'Inga oavsiktliga toner från A-strängen i 110 BPM.' }),
];

const TOOL: Record<string, string> = { gehor: '/gehor', transkribera: '/solo', jam: '/backing' };
const LEVEL: Record<string, 1 | 2 | 3> = { barre: 2, treklanger: 2, mayer: 2, farg: 3, lead: 3, rytm: 3, gehor: 2 };
export const EXERCISES: Exercise[] = [...BASE, ...MORE, ...programExercises()].map((e) => (e.tab ? { ...e, tab: padTab(e.tab) } : e));

/** Ackordgrepp som övningarna använder. Strängar tjockast först, -1 = spelas inte. */
export const CHORD_SHAPES: Record<string, Voicing> = Object.fromEntries(Object.entries(PROGRAM.chords as Record<string, (string | number)[]>).map(([name, [f, fi, barre]]) => {
  const frets = [...String(f)].map((c) => (c === 'x' ? -1 : parseInt(c, 16)));
  const auto = assignFingers(frets);
  const fingers = fi ? [...String(fi)].map((c) => (c === 'x' ? 0 : Number(c))) : auto?.fingers ?? frets.map(() => 0);
  const pl = frets.filter((x) => x > 0);
  return [name, { frets, fingers, barre: typeof barre === 'number' ? barre : fi ? 0 : auto?.barre ?? 0, position: pl.length ? Math.min(...pl) : 0, score: 0 }];
}));

interface PEx { m: string; id: string; n: string; min: number; bpm?: number; timer?: number; tool?: string; src?: string; ch?: string[]; tab: string; txt: string[]; how: string[]; ok: string }
/** Guras träningsprogram (sju moduler) som övningar. Bara övningar med enstämmig tab analyseras automatiskt. */
function programExercises(): Exercise[] {
  return (PROGRAM.exercises as PEx[]).map((d) => {
    const area = d.id.replace(/-\d+$/, '');
    const target = /(\d{2,3}) BPM/.exec(d.ok); const bpm = d.bpm ?? 0;
    const bendy = /Böjning/.test(d.n); const vib = /Vibrato/.test(d.n);
    const analyzed = !!d.tab && (d.m === 'lead' || d.m === 'mayer') && !d.ch?.length;
    const metrics: Metric[] = !analyzed ? [] : bendy ? ['bend'] : vib ? ['vibrato', 'timing'] : ['timing', 'clean'];
    return {
      id: d.id, area, name: d.n, what: d.how[0], tab: d.tab, level: LEVEL[d.m] ?? 2,
      startBpm: bpm, targetBpm: target ? Math.max(bpm, Number(target[1])) : bpm, notesPerBeat: d.m === 'rytm' ? 4 : 2, minutes: d.min,
      steps: [...d.txt, ...d.how.slice(1)], doneWhen: d.ok, metrics, bendTarget: bendy ? 2 : undefined,
      chords: d.ch, tool: d.tool ? TOOL[d.tool] : undefined, timer: d.timer, source: d.src,
    };
  });
}

/** John Mayer Master Mode: fokusområden med egna övningar (inga originaltoner från hans låtar). */
export const MAYER_FOCUS: { id: string; name: string; why: string; drill: string; exercise?: string }[] = [
  { id: 'phrasing', name: 'Phrasing (frasering)', why: 'Mayer spelar som han sjunger: korta fraser med pauser emellan.', drill: 'Spela en fras på max 5 toner, vila exakt lika länge. Gör 10 fraser över en mollblues på 70 BPM. Sjung frasen innan du spelar den.' },
  { id: 'dynamics', name: 'Dynamik', why: 'Stor skillnad mellan svaga och starka toner gör spelet levande.', drill: 'Spela samma lick fyra gånger: viskande, normalt, starkt, viskande. Coachen mäter skillnaden i dB, sikta på minst 12 dB.' },
  { id: 'timing', name: 'Timing och "lay back"', why: 'Mayer lägger ofta tonerna lite efter slaget för en avslappnad känsla.', drill: 'Med metronom på 70 BPM: spela fyra fjärdedelar exakt på slaget, sedan fyra medvetet 20–30 ms efter. Coachen visar avvikelsen i ms.' },
  { id: 'vibrato', name: 'Vibrato', why: 'Brett, långsamt handledsvibrato är hans kännetecken.', drill: 'Övning "Handledsvibrato" i Teknik. Mål 5–6 svängningar per sekund, 40–70 cent bredd.', exercise: 'vib-1' },
  { id: 'bending', name: 'Bending', why: 'Exakta bends, ofta med vibrato på toppen.', drill: 'Övning "Helt tonsteg-bend". Lägg till vibrato när du nått målet.', exercise: 'bend-1' },
  { id: 'doublestops', name: 'Double stops (dubbelgrepp)', why: 'Två toner samtidigt, ofta tersar och sexter med hybrid picking.', drill: 'D-moll pentatoniskt: spela B- och e-strängen samtidigt på band 10 och 10, sedan 13 och 13. Använd plektrum + långfinger.', exercise: 'hyb-1' },
  { id: 'blues', name: 'Bluesfrasering', why: 'Hendrix, SRV och Clapton i ett modernt sound.', drill: 'Skapa backing track: Blues, Slow blues i moll, D, 70 BPM. Improvisera med D-moll pentatoniskt läge 1 och 2.' },
];

/** Fakta om låten Belief (Continuum, 2006) som appen får visa. Själva solot importerar användaren. */
export const BELIEF_FACTS = {
  key: 'D-moll', bpm: 102, soloStart: '≈ 2:26', bars: 8,
  howToImport: 'Köp eller skaffa en licensierad tab eller Guitar Pro-fil (t.ex. från förlagets egna tabböcker eller en licensierad tabbsajt), exportera till MIDI eller text-tab och importera i Solotränaren. Appen sparar filen bara hos dig.',
};
