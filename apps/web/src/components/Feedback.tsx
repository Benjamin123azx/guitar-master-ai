import type { Feedback } from '@gma/core';
import type { MetricName } from '../lib/store';
import { METRIC_SV } from '../lib/evaluate';
import { Bar } from './ui';

export function FeedbackList({ items }: { items: Feedback[] }) {
  if (!items.length) return <p className="muted">Inga råd än.</p>;
  return <ul className="feedback" aria-live="polite">{items.map((f) => <li key={f.id}><b className={f.severity}>{f.severity === 'good' ? '✓ ' : f.severity === 'fix' ? '✗ ' : '• '}{f.text}</b>{f.detail && <span className="small muted">{f.detail}</span>}</li>)}</ul>;
}
export function MetricBars({ m }: { m: Partial<Record<MetricName, number>> }) {
  const keys = Object.keys(m) as MetricName[];
  if (!keys.length) return null;
  return <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>{keys.map((k) => <div key={k}><div className="row small" style={{ justifyContent: 'space-between' }}><span>{METRIC_SV[k]}</span><b>{m[k]}</b></div><Bar value={m[k]!} color={m[k]! >= 80 ? 'var(--green)' : m[k]! >= 60 ? 'var(--gold)' : 'var(--acc)'} /></div>)}</div>;
}
