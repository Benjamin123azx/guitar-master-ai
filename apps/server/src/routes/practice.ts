import type { FastifyInstance } from 'fastify';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { ACHIEVEMENTS, computeStats, validateTuning, xpForSession } from '@gma/core';

export const METRICS = ['precision', 'timing', 'technique', 'bending', 'vibrato', 'dynamics', 'clean', 'muting'] as const;
export const SessionIn = z.object({
  module: z.string().min(1).max(40), exerciseId: z.string().max(80).optional(),
  minutes: z.number().min(0).max(600), bpm: z.number().int().min(20).max(400).optional(),
  score: z.number().min(0).max(100).optional(), notes: z.string().max(2000).optional(),
  startedAt: z.string().datetime().optional(),
  metrics: z.partialRecord(z.enum(METRICS), z.number().min(0).max(100)).optional(),
});


export type SessionInput = z.infer<typeof SessionIn>;
/** Låser användarens synk så att två enheter som skriver samtidigt hamnar i ordning (sync_seq följer commit-ordningen). */
export const lockUser = (c: PoolClient, uid: string) => c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [uid]);

/** Sparar ett pass med XP, mätvärden, tempo-rekord och nya prestationer. Körs inne i en transaktion. */
export async function insertSession(c: PoolClient, uid: string, b: SessionInput, id?: string, updatedAt?: string) {
  const prev = b.exerciseId ? (await c.query('SELECT best_bpm FROM exercise_progress WHERE user_id = $1 AND exercise_id = $2', [uid, b.exerciseId])).rows[0]?.best_bpm ?? 0 : 0;
  const accuracy = b.metrics?.precision;
  const xp = xpForSession({ date: '', minutes: b.minutes, module: b.module, bpm: b.bpm, accuracy, score: b.score }, prev);
  const { rows } = await c.query(
    `INSERT INTO practice_sessions (id, user_id, module, exercise_id, started_at, minutes, bpm, score, notes, xp, metrics, updated_at)
     VALUES (COALESCE($11::uuid, gen_random_uuid()),$1,$2,$3,COALESCE($4::timestamptz, now()),$5,$6,$7,$8,$9,$10,COALESCE($12::timestamptz, now())) RETURNING *`,
    [uid, b.module, b.exerciseId ?? null, b.startedAt ?? null, b.minutes, b.bpm ?? null, b.score ?? null, b.notes ?? null, xp, b.metrics ? JSON.stringify(b.metrics) : null, id ?? null, updatedAt ?? null]);
  const s = rows[0];
  for (const [m, v] of Object.entries(b.metrics ?? {})) await c.query('INSERT INTO skill_metrics (session_id, user_id, metric, value, recorded_at) VALUES ($1,$2,$3,$4,$5)', [s.id, uid, m, v, s.started_at]);
  if (xp) await c.query('INSERT INTO xp_events (user_id, amount, reason, session_id) VALUES ($1,$2,$3,$4)', [uid, xp, `Övning: ${b.module}`, s.id]);
  if (b.exerciseId && b.bpm) await c.query(
    `INSERT INTO exercise_progress (user_id, exercise_id, current_bpm, best_bpm) VALUES ($1,$2,$3,$3)
     ON CONFLICT (user_id, exercise_id) DO UPDATE SET best_bpm = GREATEST(exercise_progress.best_bpm, EXCLUDED.best_bpm), updated_at = now()`, [uid, b.exerciseId, b.bpm]);
  // prestationer
  const all = (await c.query('SELECT started_at, minutes, module, bpm, score, exercise_id FROM practice_sessions WHERE user_id = $1', [uid])).rows;
  const stats = computeStats(all.map((r) => ({ date: new Date(r.started_at).toISOString(), minutes: Number(r.minutes), module: r.exercise_id ?? r.module, bpm: r.bpm ?? undefined, score: r.score === null ? undefined : Number(r.score) })));
  const have = new Set((await c.query('SELECT achievement_id FROM achievements_unlocked WHERE user_id = $1', [uid])).rows.map((r) => r.achievement_id));
  const fresh = ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.test(stats));
  for (const a of fresh) { await c.query('INSERT INTO achievements_unlocked (user_id, achievement_id) VALUES ($1,$2)', [uid, a.id]); await c.query('INSERT INTO xp_events (user_id, amount, reason) VALUES ($1, 100, $2)', [uid, `Prestation: ${a.name}`]) }
  return { session: s, xp, newAchievements: fresh.map(({ id, name, desc, badge }) => ({ id, name, desc, badge })) };
}

export async function practiceRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.auth);

  app.post('/sessions', async (req, rep) => {
    const b = SessionIn.parse(req.body); const uid = req.user.sub;
    const c = await app.db.connect();
    try {
      await c.query('BEGIN'); await lockUser(c, uid);
      const out = await insertSession(c, uid, b);
      await c.query('COMMIT');
      return rep.code(201).send(out);
    } catch (e) { await c.query('ROLLBACK'); throw e } finally { c.release() }
  });

  app.get('/sessions', async (req) => {
    const q = z.object({ limit: z.coerce.number().int().min(1).max(500).default(50) }).parse(req.query);
    return (await app.db.query('SELECT * FROM practice_sessions WHERE user_id = $1 ORDER BY started_at DESC LIMIT $2', [req.user.sub, q.limit])).rows;
  });

  app.get('/exercises/progress', async (req) => (await app.db.query('SELECT * FROM exercise_progress WHERE user_id = $1', [req.user.sub])).rows);
  app.put('/exercises/:id/progress', async (req) => {
    const { id } = z.object({ id: z.string().max(80) }).parse(req.params);
    const b = z.object({ currentBpm: z.number().int().min(20).max(400), cleanRuns: z.number().int().min(0).max(100) }).parse(req.body);
    return (await app.db.query(
      `INSERT INTO exercise_progress (user_id, exercise_id, current_bpm, best_bpm, clean_runs) VALUES ($1,$2,$3,$3,$4)
       ON CONFLICT (user_id, exercise_id) DO UPDATE SET current_bpm = $3, clean_runs = $4, best_bpm = GREATEST(exercise_progress.best_bpm, $3), updated_at = now() RETURNING *`,
      [req.user.sub, id, b.currentBpm, b.cleanRuns])).rows[0];
  });

  app.get('/tunings', async (req) => (await app.db.query('SELECT id, name, notes FROM custom_tunings WHERE user_id = $1 ORDER BY created_at', [req.user.sub])).rows);
  app.post('/tunings', async (req, rep) => {
    const b = z.object({ name: z.string().min(1).max(40), notes: z.array(z.number().int()).min(4).max(8) }).parse(req.body);
    const err = validateTuning(b.notes); if (err) return rep.code(400).send({ error: err });
    const { rows } = await app.db.query('INSERT INTO custom_tunings (user_id, name, notes) VALUES ($1,$2,$3) ON CONFLICT (user_id, name) DO UPDATE SET notes = $3 RETURNING id, name, notes', [req.user.sub, b.name, b.notes]);
    return rep.code(201).send(rows[0]);
  });
  app.delete('/tunings/:id', async (req, rep) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await app.db.query('DELETE FROM custom_tunings WHERE id = $1 AND user_id = $2', [id, req.user.sub]);
    return rep.code(204).send();
  });
}
