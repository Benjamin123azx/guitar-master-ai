import { describe, expect, it } from 'vitest';
import { LOOPBACK_MAX_SPREAD_MS, TAP_MAX_SPREAD_MS, calibrationClicks, findResponses, latencyFrom } from '../src';

const SR = 48000;
function noiseGen(seed = 1) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 } }
/** En inspelning med klick (kort avklingande brus/ton) vid givna tider plus bakgrundsbrus. */
function rec(times: number[], dur: number, amp = 0.4, noise = 0.003, kind: 'click' | 'pluck' = 'click') {
  const n = noiseGen(); const out = new Float32Array(Math.floor(dur * SR));
  for (let i = 0; i < out.length; i++) out[i] = n() * noise * 2;
  for (const t of times) {
    const s0 = Math.round(t * SR); const len = Math.round((kind === 'click' ? 0.02 : 0.12) * SR);
    for (let i = 0; i < len && s0 + i < out.length; i++) {
      const env = Math.exp(-i / (kind === 'click' ? 0.003 : 0.02) / SR);
      out[s0 + i] += amp * env * (kind === 'click' ? Math.sin(2 * Math.PI * 1000 * i / SR) : Math.sin(2 * Math.PI * 110 * i / SR) + 0.4 * n());
    }
  }
  return out;
}

describe('latenskalibrering', () => {
  it('loopback: hittar fördröjningen med under 1 ms fel', () => {
    const clicks = calibrationClicks();
    for (const lat of [0.012, 0.0375, 0.081]) {
      const r = latencyFrom(findResponses(rec(clicks.map((c) => c + lat), 5), SR, clicks), LOOPBACK_MAX_SPREAD_MS);
      expect(r.ok, r.message).toBe(true);
      expect(Math.abs(r.latencyMs - lat * 1000)).toBeLessThan(1);
    }
  });
  it('tål ett missat klick och en avvikare', () => {
    const clicks = calibrationClicks();
    const heard = clicks.map((c, i) => c + 0.04 + (i === 3 ? 0.09 : 0)).filter((_, i) => i !== 5);
    const r = latencyFrom(findResponses(rec(heard, 5), SR, clicks), LOOPBACK_MAX_SPREAD_MS);
    expect(r.ok, r.message).toBe(true); expect(r.used).toBe(6);
    expect(Math.abs(r.latencyMs - 40)).toBeLessThan(1);
  });
  it('knackning: medianen tål ojämna anslag, även före klicket', () => {
    const clicks = calibrationClicks();
    const jitter = [-0.012, 0.008, 0.003, -0.006, 0.011, -0.002, 0.005, -0.009];
    const taps = clicks.map((c, i) => c + 0.05 + jitter[i]);
    const r = latencyFrom(findResponses(rec(taps, 5, 0.3, 0.003, 'pluck'), SR, clicks, 0.35, -0.15), TAP_MAX_SPREAD_MS);
    expect(r.ok, r.message).toBe(true);
    expect(Math.abs(r.latencyMs - 50)).toBeLessThan(10);
  });
  it('säger ifrån när inget hörs', () => {
    const r = latencyFrom(findResponses(rec([], 5), SR, calibrationClicks()), LOOPBACK_MAX_SPREAD_MS);
    expect(r.ok).toBe(false); expect(r.message).toMatch(/bara 0 av 8/);
  });
});
