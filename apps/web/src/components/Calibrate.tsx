import { useState } from 'react';
import { LOOPBACK_MAX_SPREAD_MS, TAP_MAX_SPREAD_MS, calibrationClicks, findResponses, latencyFrom, type LatencyResult } from '@gma/core';
import { audio, click } from '../audio/engine';
import { micErrorText, openMic, record, releaseMic, roundTrip } from '../lib/mic';
import { latencySetting, setLatency } from '../lib/store';
import { wait } from '../lib/takes';

/** Mäter fördröjningen mellan klick och mikrofon, så att timingvärdena blir rätt på just din utrustning. */
export function Calibrate() {
  const [cur, setCur] = useState(latencySetting()); const [busy, setBusy] = useState(''); const [res, setRes] = useState<LatencyResult | null>(null); const [err, setErr] = useState(''); const [est, setEst] = useState<number | null>(null);
  const run = async (method: 'loopback' | 'tap') => {
    setErr(''); setRes(null);
    try {
      const mic = await openMic();
      try {
        setEst(Math.round(roundTrip(mic) * 1000));
        const c = audio(); const rec = await record(mic);
        const base = c.currentTime + (method === 'tap' ? 2 : 0.3); // knackning: en takts inräkning först
        if (method === 'tap') for (let i = 0; i < 4; i++) click(c.currentTime + 0.1 + i * 0.5, i === 0, 0.5);
        const times = calibrationClicks(method === 'tap' ? 12 : 8, 0.5, 0).map((t) => base + t);
        times.forEach((t, i) => click(t, i === 0, 0.9));
        setBusy(method === 'tap' ? 'Lyssna på inräkningen, slå sedan an på varje klick ...' : 'Lyssnar på klicken ...');
        await wait((times[times.length - 1] - c.currentTime + 0.6) * 1000);
        const samples = rec.stop();
        const r = latencyFrom(findResponses(samples, rec.sr, times.map((t) => t - rec.t0), 0.35, method === 'tap' ? -0.15 : 0), method === 'tap' ? TAP_MAX_SPREAD_MS : LOOPBACK_MAX_SPREAD_MS);
        setRes(r);
        if (r.ok) { const l = { ms: r.latencyMs, method, spreadMs: r.spreadMs, at: new Date().toISOString() }; setLatency(l); setCur(l) }
      } finally { releaseMic() }
    } catch (e) { setErr(micErrorText(e)) } finally { setBusy('') }
  };
  return (
    <div className="card stack">
      <p>Ljud tar tid genom datorn: från att appen spelar ett klick tills det hörs, och från att du spelar tills det når appen. Utan mätning gissar appen{est !== null ? ` (webbläsaren säger ${est} ms)` : ''}, och gissningen kan vara fel med 10–40 ms. Då ser din timing sen ut fast den är rätt.</p>
      <p><b>Nu används:</b> {cur ? `${cur.ms} ms, uppmätt ${new Date(cur.at).toLocaleDateString('sv-SE')} (${cur.method === 'loopback' ? 'automatiskt' : 'knackning'}, spridning ${cur.spreadMs} ms).` : 'webbläsarens gissning (inte kalibrerat).'}</p>
      <ol className="steps">
        <li><b>Automatiskt (bäst):</b> använd högtalare, inte hörlurar. Ställ volymen så att klicken hörs tydligt och håll det tyst i rummet. Appen spelar 8 klick och hör dem själv i mikrofonen. Tar 5 sekunder.</li>
        <li><b>Knackning (om du har hörlurar):</b> dämpa strängarna med vänsterhanden och slå an på varje klick, 12 gånger, så exakt du kan. Mindre exakt än automatiskt eftersom din egen timing räknas in.</li>
      </ol>
      <div className="row">
        <button className="btn primary" disabled={!!busy} onClick={() => run('loopback')}>Mät automatiskt</button>
        <button className="btn" disabled={!!busy} onClick={() => run('tap')}>Mät med knackning</button>
        {cur && <button className="btn" disabled={!!busy} onClick={() => { setLatency(null); setCur(null) }}>Använd gissningen igen</button>}
      </div>
      {busy && <p role="status">{busy}</p>}
      {res && <p className={res.ok ? 'good' : 'fix'} role="status">{res.ok ? 'Klart! ' : 'Det gick inte: '}{res.message}</p>}
      {err && <p className="fix">{err}</p>}
      <p className="small muted">Mätningen sparas bara i den här webbläsaren, eftersom varje dator och ljudkort har sin egen fördröjning. Gör om den om du byter mikrofon, ljudkort eller hörlurar.</p>
    </div>
  );
}
