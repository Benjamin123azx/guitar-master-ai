import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ACHIEVEMENTS, levelFromXp, levelTitle } from '@gma/core';

const GoalIn = z.object({ period: z.enum(['daily', 'weekly', 'monthly']), kind: z.enum(['minutes', 'sessions', 'bpm', 'score']), target: z.number().positive().max(10000), exerciseId: z.string().max(80).optional() });
const PERIOD_SQL = { daily: "date_trunc('day', now())", weekly: "date_trunc('week', now())", monthly: "date_trunc('month', now())" } as const;

export async function progressRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.auth);

  app.get('/stats/summary', async (req) => {
    const uid = req.user.sub; const db = app.db;
    const [tot, xp, days, bpm, week] = await Promise.all([
      db.query('SELECT COALESCE(SUM(minutes),0)::float AS minutes, COUNT(*)::int AS sessions FROM practice_sessions WHERE user_id = $1', [uid]),
      db.query('SELECT COALESCE(SUM(amount),0)::int AS xp FROM xp_events WHERE user_id = $1', [uid]),
      db.query(`SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(SUM(s.minutes),0)::float AS minutes
                FROM generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d
                LEFT JOIN practice_sessions s ON s.user_id = $1 AND date_trunc('day', s.started_at) = d GROUP BY d ORDER BY d`, [uid]),
      db.query(`SELECT exercise_id, to_char(date_trunc('day', started_at), 'YYYY-MM-DD') AS day, MAX(bpm)::int AS bpm FROM practice_sessions
                WHERE user_id = $1 AND bpm IS NOT NULL AND exercise_id IS NOT NULL GROUP BY 1, 2 ORDER BY 2`, [uid]),
      db.query(`SELECT COUNT(DISTINCT date_trunc('day', started_at))::int AS days FROM practice_sessions WHERE user_id = $1 AND started_at >= date_trunc('week', now())`, [uid]),
    ]);
    // dagar i följd (räknat bakåt från i dag eller i går)
    const active = new Set(days.rows.filter((r) => r.minutes > 0).map((r) => r.day));
    let streak = 0; const d = new Date();
    if (!active.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1);
    while (active.has(d.toISOString().slice(0, 10))) { streak++; d.setUTCDate(d.getUTCDate() - 1) }
    const lv = levelFromXp(xp.rows[0].xp);
    const bpmHistory: Record<string, { day: string; bpm: number }[]> = {};
    for (const r of bpm.rows) (bpmHistory[r.exercise_id] ??= []).push({ day: r.day, bpm: r.bpm });
    return { ...tot.rows[0], xp: xp.rows[0].xp, level: lv.level, levelTitle: levelTitle(lv.level), levelInto: lv.into, levelNeed: lv.need, streakDays: streak, daysThisWeek: week.rows[0].days, minutesPerDay: days.rows, bpmHistory };
  });

  app.get('/stats/metrics', async (req) => {
    const q = z.object({ days: z.coerce.number().int().min(1).max(365).default(90) }).parse(req.query);
    const { rows } = await app.db.query(
      `SELECT metric, to_char(date_trunc('day', recorded_at), 'YYYY-MM-DD') AS day, ROUND(AVG(value), 1)::float AS value
       FROM skill_metrics WHERE user_id = $1 AND recorded_at > now() - make_interval(days => $2) GROUP BY 1, 2 ORDER BY 2`, [req.user.sub, q.days]);
    const out: Record<string, { day: string; value: number }[]> = {};
    for (const r of rows) (out[r.metric] ??= []).push({ day: r.day, value: r.value });
    return out;
  });

  app.get('/goals', async (req) => {
    const uid = req.user.sub;
    const goals = (await app.db.query('SELECT * FROM goals WHERE user_id = $1 AND active ORDER BY created_at', [uid])).rows;
    return Promise.all(goals.map(async (g) => {
      const since = PERIOD_SQL[g.period as keyof typeof PERIOD_SQL];
      const expr = g.kind === 'minutes' ? 'COALESCE(SUM(minutes),0)' : g.kind === 'sessions' ? 'COUNT(*)' : g.kind === 'bpm' ? 'COALESCE(MAX(bpm),0)' : 'COALESCE(MAX(score),0)';
      const { rows } = await app.db.query(`SELECT ${expr}::float AS v FROM practice_sessions WHERE user_id = $1 AND started_at >= ${since} AND ($2::text IS NULL OR exercise_id = $2)`, [uid, g.exercise_id]);
      return { ...g, target: Number(g.target), current: rows[0].v, done: rows[0].v >= Number(g.target) };
    }));
  });
  app.post('/goals', async (req, rep) => {
    const b = GoalIn.parse(req.body);
    const { rows } = await app.db.query('INSERT INTO goals (user_id, period, kind, target, exercise_id) VALUES ($1,$2,$3,$4,$5) RETURNING *', [req.user.sub, b.period, b.kind, b.target, b.exerciseId ?? null]);
    return rep.code(201).send(rows[0]);
  });
  app.delete('/goals/:id', async (req, rep) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await app.db.query('UPDATE goals SET active = false WHERE id = $1 AND user_id = $2', [id, req.user.sub]);
    return rep.code(204).send();
  });

  app.get('/achievements', async (req) => {
    const got = new Map((await app.db.query('SELECT achievement_id, unlocked_at FROM achievements_unlocked WHERE user_id = $1', [req.user.sub])).rows.map((r) => [r.achievement_id, r.unlocked_at]));
    return ACHIEVEMENTS.map(({ id, name, desc, badge }) => ({ id, name, desc, badge, unlockedAt: got.get(id) ?? null }));
  });
  app.get('/leaderboard', async (req) => {
    const { rows } = await app.db.query('SELECT user_id, display_name, xp FROM weekly_leaderboard ORDER BY xp DESC LIMIT 50');
    return rows.map((r, i) => ({ rank: i + 1, displayName: r.display_name, xp: r.xp, me: r.user_id === req.user.sub }));
  });
}
