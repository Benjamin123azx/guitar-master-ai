/**
 * AI-coachen: översätter mätvärden till konkreta råd på svenska.
 * Reglerna är medvetet enkla och förklarbara; en språkmodell kan läggas ovanpå (se docs).
 */
import type { NoteEvent, TimingInfo, VibratoInfo, BendInfo } from './dsp/analysis';

export type Severity = 'good' | 'tip' | 'fix';
export interface Feedback { id: string; severity: Severity; text: string; detail?: string }

export interface CoachInput {
  timing?: TimingInfo; vibratos?: VibratoInfo[]; bends?: BendInfo[]; notes?: NoteEvent[];
  /** målton i cent-tolerans för renhet */ pitchErrorsCents?: number[]; ringInGaps?: number;
  /** önskat vibrato, standard är Mayer-liknande 5–6,5 Hz och 30–70 cent */
  vibratoTarget?: { minHz: number; maxHz: number; minWidth: number; maxWidth: number };
}

export const DEFAULT_VIBRATO = { minHz: 4.8, maxHz: 6.8, minWidth: 30, maxWidth: 80 };

export function coach(input: CoachInput): Feedback[] {
  const out: Feedback[] = [];
  const t = input.timing;
  if (t && t.offsetsMs.length >= 4) {
    if (t.meanMs < -20) out.push({ id: 'early', severity: 'fix', text: 'Du spelar före beatet.', detail: `I snitt ${Math.round(-t.meanMs)} ms för tidigt. Lyssna på klicket och vänta in det, slappna av i högerhanden.` });
    else if (t.meanMs > 20) out.push({ id: 'late', severity: 'fix', text: 'Du spelar efter beatet.', detail: `I snitt ${Math.round(t.meanMs)} ms för sent. Förbered nästa ton tidigare med vänsterhanden.` });
    if (t.stdMs < 15 && Math.abs(t.meanMs) <= 20) out.push({ id: 'steady', severity: 'good', text: 'Timingen är stabil.', detail: `Spridning bara ${Math.round(t.stdMs)} ms.` });
    else if (t.stdMs > 35) out.push({ id: 'uneven', severity: 'fix', text: 'Timingen svajar.', detail: `Anslagen sprider ±${Math.round(t.stdMs)} ms. Sänk tempot 10 % tills det känns lätt.` });
  }
  const tv = input.vibratoTarget ?? DEFAULT_VIBRATO;
  const vs = (input.vibratos ?? []).filter((v) => v.present);
  if (vs.length) {
    const rate = avg(vs.map((v) => v.rateHz)), width = avg(vs.map((v) => v.widthCents));
    if (rate > tv.maxHz) out.push({ id: 'vib-fast', severity: 'fix', text: 'Vibratot är för snabbt.', detail: `${rate.toFixed(1)} svängningar per sekund, sikta på ${tv.minHz}–${tv.maxHz}. Rotera från handleden, inte fingret.` });
    else if (rate < tv.minHz) out.push({ id: 'vib-slow', severity: 'fix', text: 'Vibratot är för långsamt.', detail: `${rate.toFixed(1)} svängningar per sekund, sikta på ${tv.minHz}–${tv.maxHz}.` });
    else out.push({ id: 'vib-rate', severity: 'good', text: 'Vibratots hastighet sitter.', detail: `${rate.toFixed(1)} svängningar per sekund.` });
    if (width < tv.minWidth) out.push({ id: 'vib-narrow', severity: 'tip', text: 'Vibratot är smalt.', detail: `${Math.round(width)} cent brett. Tryck strängen lite längre, ungefär en kvarts ton.` });
    else if (width > tv.maxWidth) out.push({ id: 'vib-wide', severity: 'tip', text: 'Vibratot är brett.', detail: `${Math.round(width)} cent brett. Bra som effekt, men håll det smalare för det mesta.` });
    const reg = avg(vs.map((v) => v.regularity));
    if (reg < 0.55) out.push({ id: 'vib-uneven', severity: 'tip', text: 'Vibratot är ojämnt.', detail: 'Svängningarna har olika längd. Öva med metronom: två svängningar per klick på 80 BPM.' });
  }
  const bs = input.bends ?? [];
  if (bs.length) {
    const misses = bs.filter((b) => !b.ok);
    if (!misses.length) out.push({ id: 'bend-ok', severity: 'good', text: 'Bendarna når rätt ton.' });
    else {
      const e = avg(misses.map((b) => b.errorCents));
      out.push({ id: e < 0 ? 'bend-flat' : 'bend-sharp', severity: 'fix', text: e < 0 ? 'Bendarna når inte rätt ton.' : 'Bendarna går över målet.', detail: `${misses.length} av ${bs.length} missar med i snitt ${Math.round(Math.abs(e))} cent. Spela måltonen först, bend sedan tills det låter likadant. Använd tre fingrar.` });
    }
  }
  const pe = input.pitchErrorsCents ?? [];
  if (pe.length >= 3) {
    const bad = pe.filter((c) => Math.abs(c) > 25).length / pe.length;
    if (bad < 0.1) out.push({ id: 'clean', severity: 'good', text: 'Tonerna är rena.' });
    else out.push({ id: 'pitchy', severity: 'fix', text: 'Vissa toner låter falska.', detail: `${Math.round(bad * 100)} % ligger mer än en kvarts halvton fel. Tryck precis bakom bandet och inte för hårt.` });
  }
  if (input.ringInGaps !== undefined) {
    if (input.ringInGaps > 0.18) out.push({ id: 'mute', severity: 'fix', text: 'Du dämpar inte strängarna korrekt.', detail: 'Det ringer i pauserna. Lägg handflatan lätt mot strängarna vid stallet och låt oanvända vänsterfingrar vila på strängarna.' });
    else if (input.ringInGaps < 0.08) out.push({ id: 'mute-ok', severity: 'good', text: 'Rent mellan tonerna, bra dämpning.' });
  }
  return out;
}
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
