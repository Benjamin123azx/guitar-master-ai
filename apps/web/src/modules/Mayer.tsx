import { Link } from 'react-router-dom';
import { BELIEF_FACTS, MAYER_FOCUS, MAYER_WEIGHTS, EXERCISES } from '@gma/core';
import { Section } from '../components/ui';
import { SoloTrainer } from './SoloTrainer';

/** Modul 7 och 13: John Mayer Master Mode med Mayer Accuracy Score. */
export function Mayer() {
  return (
    <div>
      <h1>John Mayer Master Mode</h1>
      <p className="lead">Träna det som gör Mayers spel: frasering, dynamik, timing, vibrato, bends, dubbelgrepp och bluesfrasering. Varje område har en exakt övning. Sist: spela Belief mot din egen förlaga och få ett betyg från 0 till 100.</p>
      <div className="grid">{MAYER_FOCUS.map((f) => {
        const ex = f.exercise ? EXERCISES.find((e) => e.id === f.exercise) : undefined;
        return <div key={f.id} className="card"><h3>{f.name}</h3><p className="small muted">{f.why}</p><p className="small"><b>Övning:</b> {f.drill}</p>{ex && <Link to={`/teknik?ovning=${ex.id}`} className="small">Öppna "{ex.name}" i Teknik →</Link>}{f.id === 'blues' && <Link to="/backing" className="small">Skapa backing track →</Link>}</div>;
      })}</div>
      <Section title="Belief" lead={`Tonart ${BELIEF_FACTS.key}, ungefär ${BELIEF_FACTS.bpm} BPM, solot börjar runt ${BELIEF_FACTS.soloStart}.`}>
        <div className="card stack">
          <p><b>Viktigt:</b> appen innehåller inte Mayers toner. Solot är upphovsrättsskyddat, så du importerar själv en version du har rätt att använda. {BELIEF_FACTS.howToImport}</p>
          <p>När filen är importerad jämför appen ditt spel ton för ton mot den: exakta bends (hur högt och hur snabbt), vibrato (hastighet och bredd), timing (millisekunder från förlagan), attack och dynamik, slides, hammer-ons och pull-offs.</p>
          <h3>Mayer Accuracy Score</h3>
          <ul className="steps">{Object.entries(MAYER_WEIGHTS).map(([k, w]) => <li key={k}>{({ pitch: 'Tonträffsäkerhet', timing: 'Timing', vibrato: 'Vibrato', bending: 'Bending', dynamics: 'Dynamik', phrasing: 'Phrasing' } as Record<string, string>)[k]}: {Math.round(w * 100)} %</li>)}</ul>
          <p className="small muted">Nivåer: 0–59 Beginner, 60–79 Intermediate, 80–89 Advanced, 90–95 Pro, 96–100 Mayer Master.</p>
          <h3>14 dagar till Belief</h3>
          <ol className="steps">
            <li>Dag 1–2: Lyssna på solot 10 gånger utan gitarr. Sjung med i första frasen.</li>
            <li>Dag 3–4: Takt 1–2 på 50 % fart. Loopa tills betyget är över 70.</li>
            <li>Dag 5–6: Takt 3–4 på 50 %. Sedan takt 1–4 ihop.</li>
            <li>Dag 7–8: Takt 5–8 på 50 %. Lägg extra tid på bends med vibrato.</li>
            <li>Dag 9–10: Hela solot på 75 %, automatisk progression på.</li>
            <li>Dag 11–12: 90 %. Fokus dynamik: svaga toner svagare, starka starkare.</li>
            <li>Dag 13–14: 100 %. Spela in tre tagningar per dag och jämför betyget.</li>
          </ol>
        </div>
      </Section>
      <Section title="Träna mot din förlaga"><SoloTrainer mayer /></Section>
    </div>
  );
}
