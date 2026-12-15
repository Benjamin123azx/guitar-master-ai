import { useMemo, useState } from 'react';
import { CATEGORY_NAMES, KEYS, QUALITIES, chordName, chordTheory, voicingMidi, voicings, type ChordCategory } from '@gma/core';
import { ChordDiagram } from '../components/ChordDiagram';
import { useSettings, useTuning } from '../lib/hooks';
import { playChord, STRUM_NAMES, MODEL_NAMES, type StrumStyle, type GuitarModel } from '../audio/engine';
import { SaveSession } from '../components/SaveSession';
import { Section, Term } from '../components/ui';

/** Modul 2: Ackordbibliotek. Greppen räknas fram för vald stämning, så alla tonarter och typer finns. */
export function Chords() {
  const st = useSettings(); const tuning = useTuning();
  const [root, setRoot] = useState(0); const [cat, setCat] = useState<ChordCategory | 'all'>('all'); const [sym, setSym] = useState('');
  const [style, setStyle] = useState<StrumStyle>('down'); const [model, setModel] = useState<GuitarModel>(st.model === 'strat' ? 'acoustic' : st.model);
  const q = QUALITIES.find((x) => x.sym === sym)!;
  const vs = useMemo(() => voicings(root, q, tuning.notes), [root, q, tuning.notes]);
  const th = chordTheory(root, q); const name = chordName(root, q);
  const list = QUALITIES.filter((x) => cat === 'all' || x.category === cat);
  return (
    <div>
      <h1>Ackordbibliotek</h1>
      <p className="lead">Välj grundton och ackordtyp. Alla grepp räknas fram för din stämning ({tuning.name}). Siffrorna i prickarna är fingrarna: 1 pekfinger, 2 långfinger, 3 ringfinger, 4 lillfinger. × = spela inte strängen, ring = öppen sträng. Tryck på ett grepp för att höra det.</p>
      <div className="row" role="group" aria-label="Grundton">{KEYS.map((k, i) => <button key={k} className={`btn small ${root === i ? 'on' : ''}`} onClick={() => setRoot(i)}>{k}</button>)}</div>
      <div className="row" style={{ marginTop: 10 }} role="group" aria-label="Kategori">
        <button className={`btn small ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>Alla</button>
        {(Object.keys(CATEGORY_NAMES) as ChordCategory[]).map((c) => <button key={c} className={`btn small ${cat === c ? 'on' : ''}`} onClick={() => { setCat(c); const f = QUALITIES.find((x) => x.category === c); if (f) setSym(f.sym) }}>{CATEGORY_NAMES[c]}</button>)}
      </div>
      <div className="row" style={{ marginTop: 10 }}>{list.map((x) => <button key={x.sym} className={`btn small ${sym === x.sym ? 'on' : ''}`} onClick={() => setSym(x.sym)}>{KEYS[root]}{x.sym || ' (dur)'}</button>)}</div>
      <div className="row" style={{ marginTop: 14 }}>
        <label className="row small">Uppspelning <select value={style} onChange={(e) => setStyle(e.target.value as StrumStyle)}>{(Object.keys(STRUM_NAMES) as StrumStyle[]).map((s) => <option key={s} value={s}>{STRUM_NAMES[s]}</option>)}</select></label>
        <label className="row small">Gitarr <select value={model} onChange={(e) => setModel(e.target.value as GuitarModel)}>{(Object.keys(MODEL_NAMES) as GuitarModel[]).map((s) => <option key={s} value={s}>{MODEL_NAMES[s]}</option>)}</select></label>
        <span className="small muted"><Term t="alla strängar uppifrån och ner i ett svep">Nedslag</Term>, <Term t="nerifrån och upp, ljusare">uppslag</Term>, <Term t="en ton i taget">arpeggio</Term>, <Term t="tummen spelar bas och fingrarna melodi (Travis-mönster)">fingerstyle</Term></span>
      </div>
      <Section title={`${name}: ${vs.length} grepp`} lead={vs.length ? 'Från lägst upp på halsen till högst. De första är oftast lättast.' : 'Inget spelbart grepp hittades i den här stämningen.'}>
        <div className="row" style={{ alignItems: 'flex-start' }}>{vs.map((v, i) => <ChordDiagram key={i} name={name} v={v} lefty={st.lefty} onClick={() => playChord(voicingMidi(v.frets, tuning.notes), style, model)} sub={v.barre ? `Barré band ${v.barre}` : v.position ? `Läge ${v.position}` : 'Öppet grepp'} />)}</div>
      </Section>
      <Section title="Musikteori">
        <div className="grid">
          <div className="card"><h3>Toner</h3><p className="cond" style={{ fontSize: '1.6rem' }}>{th.notes.join(' – ')}</p><p className="small muted">Formel: {th.formula}</p></div>
          <div className="card"><h3>Intervall</h3><ul className="steps">{th.intervals.map((x) => <li key={x.label}><b>{x.label}</b> {x.note}: {x.name}</li>)}</ul></div>
          <div className="card"><h3>Känsla</h3><p>{th.mood}</p><h3 style={{ marginTop: 10 }}>Skalor som passar</h3><p className="small">{th.scales.join(', ') || '–'}</p></div>
        </div>
      </Section>
      <Section title="Övning">
        <ol className="steps"><li>Sätt fingrarna enligt första greppet, en sträng i taget.</li><li>Spela varje sträng för sig. Låter någon dovt, tryck närmare bandet.</li><li>Lyft handen, sätt greppet igen. 10 gånger. Sedan växla till nästa grepp 10 gånger.</li></ol>
        <SaveSession module="chords" />
      </Section>
    </div>
  );
}
