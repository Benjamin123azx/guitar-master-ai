import { Link } from 'react-router-dom';
import { dailyPlan } from '@gma/core';
import { useSessions } from '../lib/hooks';
import { goalProgress, goals, levelInfo } from '../lib/store';
import { Bar, BPM } from '../components/ui';

/** Startsidan: dagens pass, nivå och mål. */
export function Home() {
  const ss = useSessions(); const lv = levelInfo(); const gs = goals();
  const plan = dailyPlan(ss, 30, new Date(), 2);
  return (
    <div>
      <h1>Hej! Dags att spela.</h1>
      <p className="lead">Här är dagens pass på 30 minuter, anpassat efter dina svagaste mätvärden de senaste två veckorna. Varje steg tar dig till rätt verktyg med exakta instruktioner.</p>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
        <div className="card stack"><h3>Dagens pass</h3><ol className="steps">{plan.map((p) => <li key={p.title}><Link to={p.route}><b>{p.title}</b></Link> <span className="pill">{p.minutes} min</span><br /><span className="small muted">{p.how}</span>{p.reason && <><br /><span className="small tip">Varför: {p.reason}</span></>}</li>)}</ol><p className="small muted"><BPM /> betyder slag per minut, alltså metronomens tempo.</p></div>
        <div className="card stack"><h3>Nivå {lv.level}: {lv.title}</h3><Bar value={lv.into} max={lv.need} /><p className="small muted">{lv.into}/{lv.need} XP till nästa nivå</p>
          <h3>Mål</h3>{gs.map((g) => { const v = goalProgress(g, ss); return <div key={g.id}><div className="row small" style={{ justifyContent: 'space-between' }}><span>{{ daily: 'I dag', weekly: 'Den här veckan', monthly: 'Den här månaden' }[g.period]}: {Math.round(v)}/{g.target} {{ minutes: 'min', sessions: 'pass', bpm: 'BPM', score: 'poäng' }[g.kind]}</span></div><Bar value={v} max={g.target} color={v >= g.target ? 'var(--green)' : undefined} /></div> })}
          <Link to="/statistik" className="small">All statistik →</Link></div>
      </div>
      <h2>Alla verktyg</h2>
      <div className="grid">{NAV.slice(1).map((n) => <Link key={n.to} to={n.to} className="card" style={{ textDecoration: 'none', color: 'inherit' }}><span className="muted small">Modul {n.n}</span><h3>{n.name}</h3><p className="small muted">{n.desc}</p></Link>)}</div>
    </div>
  );
}
export const NAV = [
  { to: '/', name: 'Start', n: '', icon: '⌂', desc: '' },
  { to: '/stamning', name: 'Stämmare', n: '1', icon: '◎', desc: 'Exakt stämning med mikrofonen. 7 stämningar + egna.' },
  { to: '/ackord', name: 'Ackord', n: '2', icon: '▦', desc: 'Alla ackord i alla tonarter, med fingersättning och ljud.' },
  { to: '/skalor', name: 'Skalor', n: '3', icon: '≋', desc: '27 skalor i alla positioner, med uppspelning och loop.' },
  { to: '/teknik', name: 'Teknik', n: '4', icon: '✋', desc: '12 tekniker och ett träningsprogram i 7 delar: över 100 exakta övningar.' },
  { to: '/gehor', name: 'Gehör', n: '4b', icon: '👂', desc: 'Intervall, ackordtyper, skalsteg och progressioner.' },
  { to: '/coach', name: 'AI-coach', n: '5', icon: '🎧', desc: 'Råd medan du spelar: timing, vibrato, bends, dämpning.' },
  { to: '/solo', name: 'Solotränare', n: '6', icon: '♫', desc: 'Importera MIDI, tab eller Guitar Pro. Loop och fart.' },
  { to: '/mayer', name: 'Mayer Mode', n: '7', icon: '★', desc: 'Mayers stil och Belief med Mayer Accuracy Score.' },
  { to: '/hals', name: 'Gitarrhalsen', n: '8', icon: '═', desc: 'Toner, skalor och ackord på halsen, live från mikrofonen.' },
  { to: '/ljud', name: 'Ljudmotor', n: '9', icon: '♪', desc: 'Fyra gitarrer och alla tekniker, syntetiserade.' },
  { to: '/backing', name: 'Backing tracks', n: '10', icon: '🥁', desc: 'Komp i sex genrer, valfri tonart och tempo.' },
  { to: '/statistik', name: 'Statistik', n: '11', icon: '📈', desc: 'Övningstid, BPM, precision och mål.' },
  { to: '/xp', name: 'XP och märken', n: '12', icon: '🏆', desc: 'Nivåer, prestationer och topplista.' },
];
