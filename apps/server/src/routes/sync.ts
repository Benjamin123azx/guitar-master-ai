/**
 * Synk åt båda hållen. Enheten skickar det den ändrat sedan sist och numret (cursor) för det senaste
 * den fått från servern. Servern sparar, och svarar med allt som ändrats efter det numret, från alla enheter.
 * Konflikter: den ändring som har senast updated_at vinner, per pass-id och per post-id.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SessionIn, insertSession, lockUser } from './practice';

const PAGE = 200;
const SessionSync = SessionIn.extend({ id: z.string().uuid(), updatedAt: z.string().datetime() });
const Rec = z.object({
  kind: z.enum(['song', 'perf', 'goal', 'bpm', 'done', 'settings', 'ear']),
  id: z.string().min(1).max(120),
  data: z.unknown().optional(),
  deleted: z.boolean().optional(),
  updatedAt: z.string().datetime(),
});
const SyncIn = z.object({ cursor: z.coerce.number().int().min(0).default(0), sessions: z.array(SessionSync).max(2000).default([]), records: z.array(Rec).max(2000).default([]) });

const sessionOut = (r: Record<string, unknown>) => ({
  id: r.id, module: r.module, exerciseId: r.exercise_id ?? undefined, date: new Date(r.started_at as string).toISOString(), minutes: Number(r.minutes),
  bpm: r.bpm ?? undefined, score: r.score === null ? undefined : Number(r.score), metrics: r.metrics ?? undefined, xp: r.xp, updatedAt: new Date(r.updated_at as string).toISOString(), seq: Number(r.sync_seq),
});
const recordOut = (r: Record<string, unknown>) => ({ kind: r.kind, id: r.id, data: r.deleted ? undefined : r.data, deleted: r.deleted || undefined, updatedAt: new Date(r.updated_at as string).toISOString(), seq: Number(r.sync_seq) });

export async function syncRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.auth);

  app.post('/', { bodyLimit: 30 * 1024 * 1024 }, async (req) => {
    const b = SyncIn.parse(req.body); const uid = req.user.sub;
    let stored = 0, skipped = 0;
    const c = await app.db.connect();
    try {
      await c.query('BEGIN'); await lockUser(c, uid);
      for (const s of b.sessions) {
        const cur = (await c.query('SELECT user_id, updated_at FROM practice_sessions WHERE id = $1', [s.id])).rows[0];
        if (!cur) { await insertSession(c, uid, { ...s, startedAt: s.startedAt }, s.id, s.updatedAt); stored++; continue }
        if (cur.user_id !== uid || new Date(cur.updated_at) >= new Date(s.updatedAt)) { skipped++; continue }
        await c.query(`UPDATE practice_sessions SET minutes = $2, bpm = $3, score = $4, metrics = $5, notes = $6, updated_at = $7, sync_seq = nextval('sync_seq') WHERE id = $1`,
          [s.id, s.minutes, s.bpm ?? null, s.score ?? null, s.metrics ? JSON.stringify(s.metrics) : null, s.notes ?? null, s.updatedAt]);
        stored++;
      }
      for (const r of b.records) {
        const size = r.data === undefined ? 0 : JSON.stringify(r.data).length;
        if (size > 8 * 1024 * 1024) { skipped++; continue }
        const res = await c.query(
          `INSERT INTO sync_records (user_id, kind, id, data, deleted, updated_at) VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (user_id, kind, id) DO UPDATE SET data = EXCLUDED.data, deleted = EXCLUDED.deleted, updated_at = EXCLUDED.updated_at, sync_seq = nextval('sync_seq')
           WHERE sync_records.updated_at < EXCLUDED.updated_at`,
          [uid, r.kind, r.id, r.deleted ? null : JSON.stringify(r.data ?? null), !!r.deleted, r.updatedAt]);
        if (res.rowCount) stored++; else skipped++;
        // tempot per övning finns också i exercise_progress, så att statistiken på servern stämmer
        if (res.rowCount && r.kind === 'bpm' && !r.deleted) {
          const bpm = Math.round(Number((r.data as { bpm?: number })?.bpm));
          if (bpm >= 20 && bpm <= 400) await c.query(
            `INSERT INTO exercise_progress (user_id, exercise_id, current_bpm, best_bpm) VALUES ($1,$2,$3,$3)
             ON CONFLICT (user_id, exercise_id) DO UPDATE SET current_bpm = $3, best_bpm = GREATEST(exercise_progress.best_bpm, $3), updated_at = now()`, [uid, r.id.slice(0, 80), bpm]);
        }
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e } finally { c.release() }

    // allt som ändrats efter enhetens nummer, i ordning, en sida i taget
    const [ss, rs] = await Promise.all([
      app.db.query('SELECT * FROM practice_sessions WHERE user_id = $1 AND sync_seq > $2 ORDER BY sync_seq LIMIT $3', [uid, b.cursor, PAGE + 1]),
      app.db.query('SELECT * FROM sync_records WHERE user_id = $1 AND sync_seq > $2 ORDER BY sync_seq LIMIT $3', [uid, b.cursor, PAGE + 1]),
    ]);
    const merged = [...ss.rows.map((r) => ({ t: 's' as const, seq: Number(r.sync_seq), r })), ...rs.rows.map((r) => ({ t: 'r' as const, seq: Number(r.sync_seq), r }))].sort((a, b2) => a.seq - b2.seq);
    const page = merged.slice(0, PAGE);
    return {
      cursor: page.length ? page[page.length - 1].seq : b.cursor,
      more: merged.length > PAGE,
      stored, skipped,
      sessions: page.filter((x) => x.t === 's').map((x) => sessionOut(x.r)),
      records: page.filter((x) => x.t === 'r').map((x) => recordOut(x.r)),
    };
  });
}
