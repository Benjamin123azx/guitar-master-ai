// Kontroll: syntesens tonhöjd mäts med samma detektor som stämmaren. Kör: npx tsx src/audio/ks-check.ts
import { cents, detectPitch, midiToFreq } from '@gma/core';
import { ksRender, type GuitarModel } from './engine';
let worst = 0;
for (const model of ['acoustic', 'strat', 'tele', 'lespaul'] as GuitarModel[]) for (const art of ['normal'] as const) for (let m = 40; m <= 88; m += 3) {
  const f = midiToFreq(m); const x = ksRender(f, 48000, model, art, 0.6);
  const r = detectPitch(x.subarray(9600, 9600 + 4096), 48000, 70, 1400);
  const c = r.f ? cents(r.f, f) : NaN; worst = Math.max(worst, Math.abs(c));
  if (!(Math.abs(c) < 3)) console.log(model, art, m, c.toFixed(2));
}
console.log('största fel', worst.toFixed(2), 'cent');
