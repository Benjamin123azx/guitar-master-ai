/**
 * Exakt schemaläggning: en timer tittar 120 ms framåt och lägger in ljud i ljudklockan,
 * så att tempot inte påverkas av att webbläsaren är upptagen.
 */
import { audio } from './engine';

export interface Timed { time: number; fire: (at: number) => void }
export class Sequencer {
  private timer: number | null = null; private idx = 0; private start = 0; private loopN = 0;
  constructor(private events: Timed[], private length: number, private opts: { loop?: boolean; rate?: number; onLoop?: (n: number) => void; onEnd?: () => void } = {}) {
    this.events = [...events].sort((a, b) => a.time - b.time);
  }
  get rate() { return this.opts.rate ?? 1 }
  /** Var i stycket (i sekunder, i originaltempo) uppspelningen är nu. */
  position(): number { if (!this.timer) return 0; return ((audio().currentTime - this.start) * this.rate) % (this.length || 1) }
  play(offset = 0.08) {
    this.stop(); const c = audio(); this.start = c.currentTime + offset; this.idx = 0; this.loopN = 0;
    this.timer = window.setInterval(() => this.tick(), 25); this.tick();
  }
  private tick() {
    const c = audio(); const ahead = c.currentTime + 0.12;
    for (;;) {
      if (this.idx >= this.events.length) {
        if (this.opts.loop && this.length > 0) { this.idx = 0; this.loopN++; this.start += this.length / this.rate; this.opts.onLoop?.(this.loopN); continue }
        if (c.currentTime > this.start + this.length / this.rate) { this.stop(); this.opts.onEnd?.() }
        return;
      }
      const e = this.events[this.idx]; const at = this.start + e.time / this.rate;
      if (at > ahead) return;
      if (at >= c.currentTime - 0.01) e.fire(at);
      this.idx++;
    }
  }
  stop() { if (this.timer) window.clearInterval(this.timer); this.timer = null }
  get playing() { return this.timer !== null }
  get startTime() { return this.start }
}
