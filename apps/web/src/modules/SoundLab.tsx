import { useState } from 'react';
import { noteNameOct } from '@gma/core';
import { MODEL_NAMES, playNote, playChord, now, type Articulation, type GuitarModel } from '../audio/engine';
import { Section } from '../components/ui';

const TECH: { id: string; name: string; desc: string; play: (m: GuitarModel, midi: number) => void }[] = [
  { id: 'normal', name: 'Vanlig ton', desc: 'Ett anslag, tonen klingar ut.', play: (m, x) => playNote({ midi: x, time: now() + 0.02, model: m, dur: 2 }) },
  { id: 'vibrato', name: 'Vibrato', desc: 'Tonen gungar ±40 cent, 5,5 gånger per sekund.', play: (m, x) => playNote({ midi: x, time: now() + 0.02, model: m, dur: 2.5, vibrato: { rate: 5.5, depthCents: 40, delay: 0.3 } }) },
  { id: 'bend', name: 'Bend (helt tonsteg)', desc: 'Tonen dras upp två halvtoner och släpps.', play: (m, x) => playNote({ midi: x, time: now() + 0.02, model: m, dur: 2.2, bend: { semis: 2, at: 0.15, rise: 0.2, release: 1.4 } }) },
  { id: 'bendvib', name: 'Bend med vibrato', desc: 'Mayer-favorit: bend, sedan vibrato på toppen.', play: (m, x) => playNote({ midi: x, time: now() + 0.02, model: m, dur: 2.5, bend: { semis: 2, at: 0.1, rise: 0.2 }, vibrato: { rate: 5, depthCents: 30, delay: 0.5 } }) },
  { id: 'slide', name: 'Slide', desc: 'Glider fem band upp.', play: (m, x) => playNote({ midi: x, time: now() + 0.02, model: m, dur: 1.5, slideTo: x + 5, slideTime: 0.25 }) },
  { id: 'palm', name: 'Palm mute', desc: 'Handflatan dämpar vid stallet: kort och tjockt.', play: (m, x) => { for (let i = 0; i < 8; i++) playNote({ midi: x, time: now() + 0.02 + i * 0.16, model: m, art: 'palmMute', vel: 0.9 }) } },
  { id: 'harmonic', name: 'Flageolett (harmonic)', desc: 'Lätt beröring över band 12 ger en klockren ton en oktav upp.', play: (m, x) => playNote({ midi: x, time: now() + 0.02, model: m, art: 'harmonic', dur: 2.5 }) },
  { id: 'dead', name: 'Dead notes', desc: 'Dämpade strängar, bara ett perkussivt "tjick".', play: (m, x) => { for (let i = 0; i < 4; i++) playNote({ midi: x, time: now() + 0.02 + i * 0.2, model: m, art: 'dead' }) } },
  { id: 'pinch', name: 'Pinch harmonic', desc: 'Tummen nuddar strängen direkt efter plektrumet: ett skrikande överton.', play: (m, x) => playNote({ midi: x, time: now() + 0.02, model: m, art: 'pinch', dur: 2, vibrato: { rate: 6, depthCents: 35, delay: 0.3 } }) },
];

/** Modul 9: Ljudmotorn. Prova gitarrer och tekniker. */
export function SoundLab() {
  const [model, setModel] = useState<GuitarModel>('strat'); const [midi, setMidi] = useState(64);
  return (
    <div>
      <h1>Ljudmotor</h1>
      <p className="lead">Alla ljud i appen görs med fysisk modellering av en sträng (Karplus-Strong), inte inspelningar. Varje gitarr har egen anslagsposition, mikrofon (pickup) och förstärkare. Tonhöjden är exakt (testad inom 0,4 cent).</p>
      <div className="row" role="group" aria-label="Gitarr">{(Object.keys(MODEL_NAMES) as GuitarModel[]).map((m) => <button key={m} className={`btn ${model === m ? 'on' : ''}`} onClick={() => setModel(m)}>{MODEL_NAMES[m]}</button>)}</div>
      <label className="row small" style={{ marginTop: 10 }}>Ton <input type="range" min={40} max={84} value={midi} onChange={(e) => setMidi(+e.target.value)} /> {noteNameOct(midi)}</label>
      <div className="grid" style={{ marginTop: 12 }}>{TECH.map((t) => <button key={t.id} className="card" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => t.play(model, midi)}><h3>▶ {t.name}</h3><p className="small muted">{t.desc}</p></button>)}
        <button className="card" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => playChord([40, 47, 52, 56, 59, 64], 'down', model)}><h3>▶ E-dur-ackord</h3><p className="small muted">Alla sex strängarna i ett nedslag.</p></button></div>
      <Section title="Ärlig kvalitetsnivå">
        <p>Modellen låter som en bra syntesgitarr: rätt tonhöjd, naturlig avklingning och tydlig skillnad mellan gitarrerna. Den låter inte som en studioinspelning av en riktig Stratocaster. Nästa steg för maximal realism (i utvecklingsplanen) är inspelade samplingar per sträng och band med flera anslagsstyrkor, plus impulssvar från riktiga gitarrkroppar och högtalarlådor.</p>
        <p className="small muted">Tekniker som används: {(['normal', 'palmMute', 'harmonic', 'dead', 'pinch'] as Articulation[]).join(', ')}, bend, vibrato och slide via tonhöjdsautomation.</p>
      </Section>
    </div>
  );
}
