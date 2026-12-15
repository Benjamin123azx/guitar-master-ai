import { useState, useSyncExternalStore } from 'react';
import { Calibrate } from '../components/Calibrate';
import { songs } from '../lib/songs';
import { onLogin, onLogout, subscribeSync, syncNow, syncStatus } from '../lib/sync';
import { MODEL_NAMES, type GuitarModel } from '../audio/engine';
import { useSettings } from '../lib/hooks';
import { setSettings, sessions } from '../lib/store';
import { api, hasAccount, setToken } from '../lib/api';
import { Section } from '../components/ui';

export function Settings() {
  const st = useSettings(); const [acc, setAcc] = useState(hasAccount());
  return (
    <div>
      <h1>Inställningar</h1>
      <div className="card stack">
        <div className="row">Tema: <button className={`btn small ${st.theme === 'dark' ? 'on' : ''}`} onClick={() => setSettings({ theme: 'dark' })}>Mörkt</button><button className={`btn small ${st.theme === 'light' ? 'on' : ''}`} onClick={() => setSettings({ theme: 'light' })}>Ljust</button></div>
        <label className="row"><input type="checkbox" checked={st.lefty} onChange={(e) => setSettings({ lefty: e.target.checked })} /> Vänsterhänt (spegla greppdiagram och hals)</label>
        <label className="row"><input type="checkbox" checked={st.flats} onChange={(e) => setSettings({ flats: e.target.checked })} /> Visa b-namn (Bb i stället för A#)</label>
        <label className="row">Standardgitarr i uppspelning <select value={st.model} onChange={(e) => setSettings({ model: e.target.value as GuitarModel })}>{(Object.keys(MODEL_NAMES) as GuitarModel[]).map((m) => <option key={m} value={m}>{MODEL_NAMES[m]}</option>)}</select></label>
      </div>
      <Section title="Mikrofonens fördröjning" lead="Gör det här en gång per dator. Det gör timingmätningen exakt.">
        <Calibrate />
      </Section>
      <Section title="Konto och synk" lead="Valfritt. Utan konto sparas allt bara i den här webbläsaren. Med konto (kräver att servern körs) synkas pass, tempon, avbockade övningar, mål, låtar, inställningar och gehörsresultat mellan alla dina enheter, och topplistan blir tillgänglig.">
        {acc ? <Account onLogout={() => { setToken(null); onLogout(); setAcc(false) }} /> : <Login onDone={() => { setAcc(true); void onLogin() }} />}
      </Section>
      <Section title="Säkerhetskopia">
        <div className="row">
          <button className="btn" onClick={() => { const data: Record<string, unknown> = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith('gma-') && k !== 'gma-token' && !k.startsWith('gma-sync')) data[k] = localStorage.getItem(k) } data['gma-songs'] = JSON.stringify(songs()); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = 'guitar-master-backup.json'; a.click() }}>Ladda ner mina data</button>
          <label className="btn">Läs in säkerhetskopia<input type="file" accept="application/json" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const d = JSON.parse(await f.text()); for (const [k, v] of Object.entries(d)) if (k.startsWith('gma-')) localStorage.setItem(k, v as string); location.reload() }} /></label>
        </div>
        <p className="small muted">{sessions().length} pass sparade lokalt.</p>
      </Section>
    </div>
  );
}
function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login'); const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [name, setName] = useState(''); const [err, setErr] = useState('');
  const go = async () => { setErr(''); try { const r = await api<{ token: string }>(`/auth/${mode}`, { body: mode === 'login' ? { email, password: pw } : { email, password: pw, displayName: name } }); setToken(r.token); onDone() } catch (e) { setErr((e as Error).message === 'Failed to fetch' ? 'Servern svarar inte. Är den igång?' : (e as Error).message) } };
  return (
    <div className="card stack" style={{ maxWidth: 420 }}>
      <div className="row"><button className={`btn small ${mode === 'login' ? 'on' : ''}`} onClick={() => setMode('login')}>Logga in</button><button className={`btn small ${mode === 'register' ? 'on' : ''}`} onClick={() => setMode('register')}>Skapa konto</button></div>
      {mode === 'register' && <input type="text" placeholder="Visningsnamn" value={name} onChange={(e) => setName(e.target.value)} />}
      <input type="email" placeholder="E-post" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      <input type="password" placeholder="Lösenord (minst 8 tecken)" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
      <button className="btn primary" onClick={go}>{mode === 'login' ? 'Logga in' : 'Skapa konto'}</button>
      {err && <p className="fix">{err}</p>}
    </div>
  );
}
function Account({ onLogout }: { onLogout: () => void }) {
  const [me, setMe] = useState<{ displayName: string; email: string; showOnLeaderboard: boolean } | null>(null);
  useState(() => { void api<typeof me>('/auth/me').then(setMe).catch(() => {}) });
  return (
    <div className="card stack" style={{ maxWidth: 420 }}>
      <p>Inloggad{me ? ` som ${me.displayName} (${me.email})` : ''}.</p>
      {me && <label className="row"><input type="checkbox" checked={me.showOnLeaderboard} onChange={async (e) => setMe(await api('/auth/me', { method: 'PATCH', body: { showOnLeaderboard: e.target.checked } }))} /> Visa mig på topplistan</label>}
      <SyncInfo />
      <button className="btn" onClick={onLogout}>Logga ut</button>
    </div>
  );
}

function SyncInfo() {
  const s = useSyncExternalStore(subscribeSync, syncStatus);
  const when = s.last ? new Date(s.last).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : null;
  return (
    <div className="stack">
      <p className="small" role="status">{s.state === 'syncing' ? 'Synkar ...' : s.state === 'error' ? `Synken misslyckades: ${s.message}` : when ? `Senast synkat ${when}.` : 'Inte synkat än.'} {s.pending ? `${s.pending} ändringar väntar på att skickas.` : 'Allt är skickat.'}</p>
      <p className="small muted">Synken sker automatiskt strax efter varje ändring, när du kommer tillbaka till fliken och varje minut. Om samma sak ändrats på två enheter vinner den senaste ändringen.</p>
      <button className="btn small" onClick={() => void syncNow()} disabled={s.state === 'syncing'}>Synka nu</button>
    </div>
  );
}
