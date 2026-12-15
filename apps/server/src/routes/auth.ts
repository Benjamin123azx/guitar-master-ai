import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../password';

const Register = z.object({ email: z.string().email().max(200), displayName: z.string().min(1).max(40), password: z.string().min(8).max(200) });
const Login = z.object({ email: z.string().email(), password: z.string().min(1) });
const Patch = z.object({ displayName: z.string().min(1).max(40).optional(), settings: z.record(z.string(), z.unknown()).optional(), showOnLeaderboard: z.boolean().optional() });
const pub = (u: Record<string, unknown>) => ({ id: u.id, email: u.email, displayName: u.display_name, settings: u.settings, showOnLeaderboard: u.show_on_leaderboard, createdAt: u.created_at });

export async function authRoutes(app: FastifyInstance) {
  app.post('/register', async (req, rep) => {
    const b = Register.parse(req.body);
    const exists = await app.db.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [b.email]);
    if (exists.rowCount) return rep.code(409).send({ error: 'Det finns redan ett konto med den e-postadressen.' });
    const { rows } = await app.db.query('INSERT INTO users (email, display_name, password_hash) VALUES (lower($1), $2, $3) RETURNING *', [b.email, b.displayName, await hashPassword(b.password)]);
    return rep.code(201).send({ token: app.jwt.sign({ sub: rows[0].id }), user: pub(rows[0]) });
  });
  app.post('/login', async (req, rep) => {
    const b = Login.parse(req.body);
    const { rows } = await app.db.query('SELECT * FROM users WHERE email = lower($1)', [b.email]);
    if (!rows[0] || !(await verifyPassword(b.password, rows[0].password_hash))) return rep.code(401).send({ error: 'Fel e-post eller lösenord.' });
    return { token: app.jwt.sign({ sub: rows[0].id }), user: pub(rows[0]) };
  });
  app.get('/me', { preHandler: app.auth }, async (req) => {
    const { rows } = await app.db.query('SELECT * FROM users WHERE id = $1', [req.user.sub]);
    return pub(rows[0]);
  });
  app.patch('/me', { preHandler: app.auth }, async (req) => {
    const b = Patch.parse(req.body);
    const { rows } = await app.db.query(
      `UPDATE users SET display_name = COALESCE($2, display_name), settings = settings || COALESCE($3::jsonb, '{}'::jsonb),
       show_on_leaderboard = COALESCE($4, show_on_leaderboard) WHERE id = $1 RETURNING *`,
      [req.user.sub, b.displayName ?? null, b.settings ? JSON.stringify(b.settings) : null, b.showOnLeaderboard ?? null]);
    return pub(rows[0]);
  });
}
