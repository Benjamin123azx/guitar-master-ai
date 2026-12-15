import { useEffect, useState, type ReactNode } from 'react';
import type { Achievement } from '@gma/core';

/** Förklarar ett ord när man håller muspekaren över eller trycker på det. */
export function Term({ t, children }: { t: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <span className="explain" title={t} tabIndex={0} onClick={() => setOpen(!open)} onKeyDown={(e) => e.key === 'Enter' && setOpen(!open)}>{children}{open && <span className="muted small"> ({t})</span>}</span>;
}
export const BPM = () => <Term t="slag per minut, alltså hur många klick metronomen ger på en minut">BPM</Term>;
export const CENT = () => <Term t="hundradels halvtonsteg. 0 = exakt rätt, ±5 hörs knappt, ±20 hörs tydligt">cent</Term>;

export function Bar({ value, max = 100, color }: { value: number; max?: number; color?: string }) {
  return <div className="bar" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemax={max}><span style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} /></div>;
}
export function Section({ title, children, lead }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return <section className="stack" style={{ marginTop: 18 }}><h2>{title}</h2>{lead && <p className="lead">{lead}</p>}{children}</section>;
}

let push: ((x: { text: string; sub?: string }) => void) | null = null;
export function toast(text: string, sub?: string) { push?.({ text, sub }) }
export function celebrate(xp: number, fresh: Achievement[]) {
  toast(`+${xp} XP`, fresh.length ? `Ny prestation: ${fresh.map((a) => `${a.badge} ${a.name}`).join(', ')}` : 'Passet är sparat.');
}
export function Toaster() {
  const [m, setM] = useState<{ text: string; sub?: string } | null>(null);
  useEffect(() => { push = (x) => setM(x); return () => { push = null } }, []);
  useEffect(() => { if (!m) return; const t = setTimeout(() => setM(null), 4000); return () => clearTimeout(t) }, [m]);
  return m ? <div className="toast" role="status"><b>{m.text}</b>{m.sub && <div className="small muted">{m.sub}</div>}</div> : null;
}
