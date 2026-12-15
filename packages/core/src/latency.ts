/**
 * Kalibrering av fördröjningen (latens): tiden från att appen spelar ett klick tills ljudet
 * kommer tillbaka in i mikrofonen. Utan kalibrering gissar appen från webbläsarens egna siffror,
 * som ofta är fel med 10–40 ms. Det gör att timingen ser sen ut fast du spelar rätt.
 *
 * Två sätt:
 *  - Automatiskt (loopback): appen spelar klick i högtalaren och hör dem i mikrofonen. Exakt, kräver högtalare.
 *  - Knackning: du slår an en dämpad sträng på varje klick. Funkar med hörlurar, men din egen timing
 *    räknas in, så medianen av många slag används och spridningen måste vara liten.
 */
export interface LatencyResult { ok: boolean; latencyMs: number; spreadMs: number; used: number; offsetsMs: number[]; message: string }

/**
 * Hittar första ljudet efter varje klick. clickTimes och svaret är i sekunder räknat från inspelningens början.
 * minDelay kan vara negativ för knackning (man slår ofta an lite före klicket).
 * Bakgrundsnivån mäts i en bit före varje klick, och tröskeln sätts klart över den.
 */
export function findResponses(samples: Float32Array, sr: number, clickTimes: number[], maxDelay = 0.35, minDelay = 0): (number | null)[] {
  return clickTimes.map((t0) => {
    const t = t0 + minDelay;
    const a = Math.max(0, Math.round((t - 0.06) * sr)), c = Math.round(t * sr), b = Math.min(samples.length, Math.round((t0 + maxDelay) * sr));
    if (b - c < 32) return null;
    let noise = 0; for (let i = a; i < c; i++) noise = Math.max(noise, Math.abs(samples[i]));
    let pv = 0; for (let i = c; i < b; i++) pv = Math.max(pv, Math.abs(samples[i]));
    if (pv < 0.004 || pv < noise * 3) return null; // inget tydligt ljud
    const thr = Math.max(noise * 2, pv * 0.2);
    for (let i = c; i < b; i++) if (Math.abs(samples[i]) >= thr) {
      // gå tillbaka till där vågen lämnade nollan, för en skarpare tidpunkt
      let k = i; const lo = Math.max(noise * 1.2, pv * 0.04);
      while (k > c && Math.abs(samples[k - 1]) >= lo) k--;
      return k / sr - t0;
    }
    return null;
  });
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };

/**
 * Räknar ut latensen från fördröjningarna (sekunder). Avvikare (mer än 3 gånger den typiska
 * avvikelsen från medianen) tas bort. Godkänt när minst 6 klick hördes och spridningen är under gränsen.
 */
export function latencyFrom(offsets: (number | null)[], maxSpreadMs: number): LatencyResult {
  const got = offsets.filter((x): x is number => x !== null).map((x) => x * 1000);
  if (got.length < 6) return { ok: false, latencyMs: 0, spreadMs: 0, used: got.length, offsetsMs: got, message: `Jag hörde bara ${got.length} av ${offsets.length} klick. Höj volymen, flytta mikrofonen närmare högtalaren eller slå an lite hårdare.` };
  const m = median(got); const mad = median(got.map((x) => Math.abs(x - m))) || 0.5;
  const kept = got.filter((x) => Math.abs(x - m) <= Math.max(3 * mad, 2));
  const lat = kept.reduce((a, b) => a + b, 0) / kept.length;
  const spread = Math.sqrt(kept.reduce((a, b) => a + (b - lat) ** 2, 0) / kept.length);
  if (kept.length < 6) return { ok: false, latencyMs: lat, spreadMs: spread, used: kept.length, offsetsMs: got, message: 'För stor skillnad mellan klicken. Försök igen i ett tystare rum.' };
  if (spread > maxSpreadMs) return { ok: false, latencyMs: lat, spreadMs: spread, used: kept.length, offsetsMs: got, message: `Spridningen blev ${spread.toFixed(1)} ms (gräns ${maxSpreadMs} ms). Försök igen${maxSpreadMs > 5 ? ' och slå an så exakt du kan på klicket' : ' i ett tystare rum'}.` };
  return { ok: true, latencyMs: Math.round(lat * 10) / 10, spreadMs: Math.round(spread * 10) / 10, used: kept.length, offsetsMs: got, message: `Fördröjningen är ${lat.toFixed(1)} ms (spridning ${spread.toFixed(1)} ms, ${kept.length} klick).` };
}

/** Klicktider för en kalibrering: n klick med jämnt mellanrum efter en kort paus. */
export const calibrationClicks = (n = 8, interval = 0.5, lead = 0.4) => Array.from({ length: n }, (_, i) => lead + i * interval);
export const LOOPBACK_MAX_SPREAD_MS = 3;
export const TAP_MAX_SPREAD_MS = 25;
