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
  it('AI-feedback utan nyckel säger det tydligt', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/coach/feedback', headers: auth(), payload: { exercise: 'x', measurements: { a: 1 }, ruleFeedback: [] } });
    expect(r.statusCode).toBe(501);
  });
});
