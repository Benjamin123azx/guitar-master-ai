/**
 * Integrationstester mot en riktig PostgreSQL. Kör med TEST_DATABASE_URL satt, annars hoppas de över.
 *   TEST_DATABASE_URL=postgres://gma:gma@localhost:5432/gma_test npm test -w @gma/server
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { buildApp } from '../src/app';
import { migrate } from '../src/migrate';
import type { FastifyInstance } from 'fastify';

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)('API', () => {
  let app: FastifyInstance; let db: pg.Pool; let token = ''; let token2 = '';
  const auth = (t = token) => ({ authorization: `Bearer ${t}` });
  beforeAll(async () => {
    const c = new pg.Client({ connectionString: url }); await c.connect();
    await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await c.end();
    await migrate(url!);
    db = new pg.Pool({ connectionString: url });
    app = await buildApp({ databaseUrl: url!, jwtSecret: 'test-secret-1234567890', port: 0, corsOrigin: '*', anthropicModel: 'x' }, db);
  });
  afterAll(async () => { await app?.close(); await db?.end() });

  it('registrerar och loggar in', async () => {
    let r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'Test@Example.com', displayName: 'Testare', password: 'hemligt123' } });
    expect(r.statusCode).toBe(201); token = r.json().token;
    r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'test@example.com', displayName: 'X', password: 'hemligt123' } });
    expect(r.statusCode).toBe(409);
    r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'test@example.com', password: 'fel' } });
    expect(r.statusCode).toBe(401);
    r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'test@example.com', password: 'hemligt123' } });
    expect(r.statusCode).toBe(200);
    r = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth() });
    expect(r.json().displayName).toBe('Testare');
    expect((await app.inject({ method: 'GET', url: '/api/auth/me' })).statusCode).toBe(401);
    r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'b@example.com', displayName: 'Bea', password: 'hemligt123' } });
    token2 = r.json().token;
  });
  it('sparar pass, ger XP och prestationer', async () => {
    let r = await app.inject({ method: 'POST', url: '/api/sessions', headers: auth(), payload: { module: 'technique', exerciseId: 'alt-1', minutes: 65, bpm: 80, metrics: { timing: 70, precision: 80 } } });
    expect(r.statusCode).toBe(201);
    expect(r.json().xp).toBe(650 + 40);
    expect(r.json().newAchievements.map((a: { id: string }) => a.id)).toEqual(['first', 'hour']);
    r = await app.inject({ method: 'POST', url: '/api/sessions', headers: auth(), payload: { module: 'technique', exerciseId: 'alt-1', minutes: 5, bpm: 90 } });
    expect(r.json().xp).toBe(50 + 50); // nytt tempo-rekord
    r = await app.inject({ method: 'POST', url: '/api/sessions', headers: auth(), payload: { module: 'x', minutes: -1 } });
    expect(r.statusCode).toBe(400);
  });
  it('statistik och diagramdata', async () => {
    const s = (await app.inject({ method: 'GET', url: '/api/stats/summary', headers: auth() })).json();
    expect(s.minutes).toBe(70); expect(s.sessions).toBe(2); expect(s.streakDays).toBe(1);
    expect(s.xp).toBe(690 + 100 + 200); expect(s.minutesPerDay).toHaveLength(30);
    expect(s.bpmHistory['alt-1'][0].bpm).toBe(90);
    const m = (await app.inject({ method: 'GET', url: '/api/stats/metrics', headers: auth() })).json();
    expect(m.timing[0].value).toBe(70);
  });
  it('mål', async () => {
    let r = await app.inject({ method: 'POST', url: '/api/goals', headers: auth(), payload: { period: 'daily', kind: 'minutes', target: 30 } });
    expect(r.statusCode).toBe(201);
    r = await app.inject({ method: 'POST', url: '/api/goals', headers: auth(), payload: { period: 'weekly', kind: 'bpm', target: 120, exerciseId: 'alt-1' } });
    const g = (await app.inject({ method: 'GET', url: '/api/goals', headers: auth() })).json();
    expect(g.map((x: { current: number; done: boolean }) => [x.current, x.done])).toEqual([[70, true], [90, false]]);
  });
  it('låtar, framföranden och isolering mellan användare', async () => {
    let r = await app.inject({ method: 'POST', url: '/api/songs', headers: auth(), payload: { title: 'Min övningslåt', sourceType: 'tab', bpm: 90, notes: [{ start: 0, end: 0.5, midi: 62 }] } });
    expect(r.statusCode).toBe(201); const id = r.json().id;
    expect((await app.inject({ method: 'GET', url: `/api/songs/${id}`, headers: auth(token2) })).statusCode).toBe(404);
    r = await app.inject({ method: 'POST', url: `/api/songs/${id}/performances`, headers: auth(), payload: { total: 91.5, parts: { pitch: 95, timing: 90, vibrato: 90, bending: 90, dynamics: 85, phrasing: 90 } } });
    expect(r.json().level).toBe('Pro');
    expect((await app.inject({ method: 'POST', url: `/api/songs/${id}/performances`, headers: auth(token2), payload: { total: 1, parts: { pitch: 1, timing: 1, vibrato: 1, bending: 1, dynamics: 1, phrasing: 1 } } })).statusCode).toBe(404);
  });
  it('egna stämningar och topplista', async () => {
    let r = await app.inject({ method: 'POST', url: '/api/tunings', headers: auth(), payload: { name: 'Min', notes: [38, 45, 50, 55, 57, 62] } });
    expect(r.statusCode).toBe(201);
    r = await app.inject({ method: 'POST', url: '/api/tunings', headers: auth(), payload: { name: 'Fel', notes: [1, 2, 3, 4] } });
    expect(r.statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/leaderboard', headers: auth() })).json()).toEqual([]);
    await app.inject({ method: 'PATCH', url: '/api/auth/me', headers: auth(), payload: { showOnLeaderboard: true } });
    const lb = (await app.inject({ method: 'GET', url: '/api/leaderboard', headers: auth() })).json();
    expect(lb[0]).toMatchObject({ rank: 1, displayName: 'Testare', me: true });
    const ach = (await app.inject({ method: 'GET', url: '/api/achievements', headers: auth() })).json();
    expect(ach.filter((a: { unlockedAt: string | null }) => a.unlockedAt).length).toBe(2);
  });
  it('synk mellan två enheter: pass, poster, senaste vinner, gravstenar', async () => {
    const sync = (body: object, t = token) => app.inject({ method: 'POST', url: '/api/sync', headers: auth(t), payload: body as Record<string, unknown> });
    const sid = '11111111-2222-4333-8444-555555555555';
    // enhet A skickar ett pass, en låt och ett tempo
    let r = await sync({ cursor: 0, sessions: [{ id: sid, module: 'technique', exerciseId: 'ham-2', minutes: 4, bpm: 72, metrics: { technique: 90 }, startedAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-10T10:05:00.000Z' }],
      records: [{ kind: 'song', id: 'song-a', data: { title: 'Egen låt', notes: [{ start: 0, end: 1, midi: 60 }] }, updatedAt: '2026-12-10T10:00:00.000Z' }, { kind: 'bpm', id: 'ham-2', data: { bpm: 76 }, updatedAt: '2026-12-10T10:06:00.000Z' }] });
    expect(r.statusCode).toBe(200); expect(r.json().stored).toBe(3);
    // enhet B har aldrig synkat: får allt, även passen som skickades förut via /sessions
    r = await sync({ cursor: 0 }); const b = r.json();
    expect(b.sessions.find((s: { id: string }) => s.id === sid)).toMatchObject({ exerciseId: 'ham-2', bpm: 72, metrics: { technique: 90 }, date: '2026-12-10T10:00:00.000Z' });
    expect(b.sessions.length).toBeGreaterThan(1);
    expect(b.records.map((x: { kind: string; id: string }) => x.kind + ':' + x.id).sort()).toEqual(['bpm:ham-2', 'song:song-a']);
    const cursorB = b.cursor;
    // samma pass igen ger ingen dubblett
    r = await sync({ cursor: cursorB, sessions: [{ id: sid, module: 'technique', minutes: 4, updatedAt: '2026-12-10T10:05:00.000Z' }] });
    expect(r.json().skipped).toBe(1); expect(r.json().sessions).toEqual([]);
    expect((await db.query('SELECT count(*)::int AS n FROM practice_sessions WHERE id = $1', [sid])).rows[0].n).toBe(1);
    // konflikt: äldre ändring förlorar, nyare vinner
    r = await sync({ cursor: cursorB, records: [{ kind: 'bpm', id: 'ham-2', data: { bpm: 60 }, updatedAt: '2026-12-10T09:00:00.000Z' }] });
    expect(r.json().skipped).toBe(1);
    r = await sync({ cursor: cursorB, records: [{ kind: 'bpm', id: 'ham-2', data: { bpm: 84 }, updatedAt: '2026-12-11T09:00:00.000Z' }] });
    expect(r.json().records).toEqual([expect.objectContaining({ kind: 'bpm', id: 'ham-2', data: { bpm: 84 } })]);
    expect((await db.query("SELECT current_bpm FROM exercise_progress WHERE exercise_id = 'ham-2'")).rows[0].current_bpm).toBe(84);
    // borttagning blir en gravsten som andra enheter får
    r = await sync({ cursor: r.json().cursor, records: [{ kind: 'song', id: 'song-a', deleted: true, updatedAt: '2026-12-12T09:00:00.000Z' }] });
    expect(r.json().records).toEqual([expect.objectContaining({ kind: 'song', id: 'song-a', deleted: true })]);
    // en annan användare ser inget och kan inte skriva över passet
    r = await sync({ cursor: 0, sessions: [{ id: sid, module: 'x', minutes: 1, updatedAt: '2027-01-01T00:00:00.000Z' }] }, token2);
    expect(r.json().sessions).toEqual([]); expect(r.json().records).toEqual([]); expect(r.json().skipped).toBe(1);
    expect((await db.query('SELECT module FROM practice_sessions WHERE id = $1', [sid])).rows[0].module).toBe('technique');
  });
  it('synk delar upp stora svar i sidor', async () => {
    const records = Array.from({ length: 450 }, (_, i) => ({ kind: 'done', id: 'ex-' + i, data: { at: '2026-12-01' }, updatedAt: '2026-12-01T00:00:00.000Z' }));
    await app.inject({ method: 'POST', url: '/api/sync', headers: auth(token2), payload: { records } });
    let cursor = 0, got = 0, pages = 0, more = true;
    while (more) { const r = (await app.inject({ method: 'POST', url: '/api/sync', headers: auth(token2), payload: { cursor } })).json(); got += r.records.length; cursor = r.cursor; more = r.more; pages++ }
    expect(got).toBe(450); expect(pages).toBe(3);
  });
  it('AI-feedback utan nyckel säger det tydligt', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/coach/feedback', headers: auth(), payload: { exercise: 'x', measurements: { a: 1 }, ruleFeedback: [] } });
    expect(r.statusCode).toBe(501);
  });
});
