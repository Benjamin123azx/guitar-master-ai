import { lazy, Suspense, useEffect } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { useSettings } from './lib/hooks';
import { setSettings } from './lib/store';
import { Toaster } from './components/ui';
import { Home, NAV } from './modules/Home';

const L = <T extends string>(f: () => Promise<Record<T, React.ComponentType>>, name: T) => lazy(() => f().then((m) => ({ default: m[name] })));
const Tuner = L(() => import('./modules/Tuner'), 'Tuner');
const Chords = L(() => import('./modules/Chords'), 'Chords');
const Scales = L(() => import('./modules/Scales'), 'Scales');
const Technique = L(() => import('./modules/Technique'), 'Technique');
const Ear = L(() => import('./modules/Ear'), 'Ear');
const Coach = L(() => import('./modules/Coach'), 'Coach');
const SoloTrainer = L(() => import('./modules/SoloTrainer'), 'SoloTrainer');
const Mayer = L(() => import('./modules/Mayer'), 'Mayer');
const FretboardPage = L(() => import('./modules/FretboardPage'), 'FretboardPage');
const SoundLab = L(() => import('./modules/SoundLab'), 'SoundLab');
const Backing = L(() => import('./modules/Backing'), 'Backing');
const Stats = L(() => import('./modules/Stats'), 'Stats');
const Progress = L(() => import('./modules/Progress'), 'Progress');
const Settings = L(() => import('./modules/Settings'), 'Settings');

export function App() {
  const st = useSettings();
  useEffect(() => { document.documentElement.dataset.theme = st.theme; document.querySelector('meta[name=theme-color]')?.setAttribute('content', st.theme === 'dark' ? '#140e0b' : '#f7f1e6') }, [st.theme]);
  return (
    <div className="shell">
      <aside className="side">
        <NavLink to="/" className="brand"><svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2C9 2 4 5 4 10c0 7 7 15 12 20 5-5 12-13 12-20 0-5-5-8-12-8z" fill="var(--acc)" /></svg>Guitar Master</NavLink>
        <nav aria-label="Moduler">{NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.to === '/'}><span className="n" aria-hidden="true">{n.icon}</span>{n.name}</NavLink>)}<NavLink to="/installningar"><span className="n" aria-hidden="true">⚙</span>Inställningar</NavLink></nav>
      </aside>
      <main className="main">
        <div className="topbar"><button className="btn small" onClick={() => setSettings({ theme: st.theme === 'dark' ? 'light' : 'dark' })} aria-label="Byt tema">{st.theme === 'dark' ? '☀ Ljust tema' : '☾ Mörkt tema'}</button></div>
        <Suspense fallback={<p className="muted">Laddar ...</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/stamning" element={<Tuner />} />
            <Route path="/ackord" element={<Chords />} />
            <Route path="/skalor" element={<Scales />} />
            <Route path="/teknik" element={<Technique />} />
            <Route path="/gehor" element={<Ear />} />
            <Route path="/coach" element={<Coach />} />
            <Route path="/solo" element={<SoloTrainer />} />
            <Route path="/mayer" element={<Mayer />} />
            <Route path="/hals" element={<FretboardPage />} />
            <Route path="/ljud" element={<SoundLab />} />
            <Route path="/backing" element={<Backing />} />
            <Route path="/statistik" element={<Stats />} />
            <Route path="/xp" element={<Progress />} />
            <Route path="/installningar" element={<Settings />} />
            <Route path="*" element={<p>Sidan finns inte. <NavLink to="/">Till start</NavLink></p>} />
          </Routes>
        </Suspense>
      </main>
      <Toaster />
    </div>
  );
}
