/**
 * Mikrofonen. Live-läge: en AnalyserNode läses ~60 gånger per sekund (stämmare, greppbräda).
 * Inspelningsläge: en AudioWorklet samlar varje sampling så att analysen blir exakt.
 * Webbläsarens brusreducering stängs av, den förstör tonhöjd och dynamik.
 */
import { audio } from '../audio/engine';
import { latencySetting } from './store';

export interface Mic { stream: MediaStream; source: MediaStreamAudioSourceNode; analyser: AnalyserNode; sr: number; close: () => void }
let shared: Mic | null = null; let users = 0;

export async function openMic(): Promise<Mic> {
  users++;
  if (shared) return shared;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Webbläsaren ger inte tillgång till mikrofonen. Använd Chrome, Edge, Firefox eller Safari över https eller localhost.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const c = audio(); const source = c.createMediaStreamSource(stream);
  const analyser = c.createAnalyser(); analyser.fftSize = 4096; analyser.smoothingTimeConstant = 0;
  source.connect(analyser);
  shared = { stream, source, analyser, sr: c.sampleRate, close: () => releaseMic() };
  return shared;
}
export function releaseMic() {
  users = Math.max(0, users - 1);
  if (users === 0 && shared) { shared.stream.getTracks().forEach((t) => t.stop()); shared.source.disconnect(); shared = null }
}
export function micErrorText(e: unknown): string {
  const n = (e as { name?: string })?.name;
  if (n === 'NotAllowedError') return 'Du sa nej till mikrofonen. Klicka på låset i adressfältet och tillåt mikrofon, ladda sedan om sidan.';
  if (n === 'NotFoundError') return 'Ingen mikrofon hittades. Koppla in en mikrofon eller ett ljudkort.';
  return (e as Error)?.message ?? 'Mikrofonen gick inte att starta.';
}

const WORKLET = `class R extends AudioWorkletProcessor{constructor(){super();this.on=true;this.port.onmessage=e=>{if(e.data==='stop')this.on=false}}
process(i){const c=i[0]&&i[0][0];if(c&&this.on)this.port.postMessage(c.slice(0));return this.on}}registerProcessor('gma-rec',R)`;
let workletReady: Promise<void> | null = null;

/** Spelar in råa samplingar tills stop() anropas. Tid 0 = ljudklockans tid vid start. */
export async function record(mic: Mic, onChunk?: (all: () => Float32Array, t0: number) => void) {
  const c = audio();
  if (!workletReady) workletReady = c.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })));
  await workletReady;
  const node = new AudioWorkletNode(c, 'gma-rec');
  const chunks: Float32Array[] = []; let len = 0; const t0 = c.currentTime;
  const all = () => { const o = new Float32Array(len); let p = 0; for (const ch of chunks) { o.set(ch, p); p += ch.length } return o };
  node.port.onmessage = (e) => { chunks.push(e.data); len += e.data.length; onChunk?.(all, t0) };
  mic.source.connect(node);
  // workleten måste vara ansluten till utgången för att köras i alla webbläsare; ljudet stängs av
  const mute = c.createGain(); mute.gain.value = 0; node.connect(mute).connect(c.destination);
  return {
    t0, sr: c.sampleRate, samples: all,
    stop: () => { node.port.postMessage('stop'); mic.source.disconnect(node); node.disconnect(); return all() },
  };
}
/** Tid från att ett klick schemaläggs tills ditt svar på det hamnar i inspelningen (utgång + ingång). */
export function roundTrip(mic: Mic): number {
  const c = audio(); const inLat = (mic.stream.getAudioTracks()[0]?.getSettings() as { latency?: number }).latency ?? 0;
  return (c.outputLatency || 0) + (c.baseLatency || 0) + inLat;
}
/** Fördröjningen som används för timing: din kalibrering om du gjort en, annars webbläsarens uppskattning. */
export function latency(mic: Mic): number { const l = latencySetting(); return l ? l.ms / 1000 : roundTrip(mic) }
