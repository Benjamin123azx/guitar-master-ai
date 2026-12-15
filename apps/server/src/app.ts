import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Config } from './config';
import type { Db } from './db';
import { authRoutes } from './routes/auth';
import { practiceRoutes } from './routes/practice';
import { progressRoutes } from './routes/progress';
import { songRoutes } from './routes/songs';
import { coachRoutes } from './routes/coach';
import { syncRoutes } from './routes/sync';

declare module 'fastify' {
  interface FastifyInstance { db: Db; config: Config; auth: (req: FastifyRequest, rep: FastifyReply) => Promise<void> }
}
declare module '@fastify/jwt' { interface FastifyJWT { payload: { sub: string }; user: { sub: string } } }

export async function buildApp(config: Config, db: Db, opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 5 * 1024 * 1024 });
  app.decorate('db', db); app.decorate('config', config);
  await app.register(cors, { origin: config.corsOrigin.split(','), credentials: true });
  await app.register(jwt, { secret: config.jwtSecret, sign: { expiresIn: '30d' } });
  app.decorate('auth', async (req: FastifyRequest, rep: FastifyReply) => {
    try { await req.jwtVerify() } catch { return rep.code(401).send({ error: 'Logga in först.' }) }
  });
  app.setErrorHandler((err: { name?: string; issues?: unknown; statusCode?: number; message: string }, _req, rep) => {
    if (err.name === 'ZodError') return rep.code(400).send({ error: 'Ogiltiga uppgifter.', issues: err.issues });
    const code = err.statusCode ?? 500; if (code >= 500) app.log.error(err);
    return rep.code(code).send({ error: code >= 500 ? 'Något gick fel på servern.' : err.message });
  });
  app.get('/api/health', async () => { await db.query('SELECT 1'); return { ok: true } });
  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(practiceRoutes, { prefix: '/api' });
  await app.register(progressRoutes, { prefix: '/api' });
  await app.register(songRoutes, { prefix: '/api/songs' });
  await app.register(coachRoutes, { prefix: '/api/coach' });
  await app.register(syncRoutes, { prefix: '/api/sync' });
  // I produktion serverar samma process den byggda webbappen (apps/web/dist)
  const web = resolve(config.webDist ?? '');
  if (config.webDist && existsSync(web)) {
    await app.register(fastifyStatic, { root: web, wildcard: false });
    app.setNotFoundHandler((req, rep) => (req.url.startsWith('/api') ? rep.code(404).send({ error: 'Finns inte.' }) : rep.sendFile('index.html')));
  }
  return app;
}
