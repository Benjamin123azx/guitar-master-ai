import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { levelFor } from '@gma/core';

const Note = z.object({ start: z.number().min(0), end: z.number().min(0), midi: z.number().int().min(0).max(127), string: z.number().int().optional(), fret: z.number().int().optional(), bend: z.number().optional(), vibrato: z.boolean().optional(), velocity: z.number().optional(), bar: z.number().int().optional() });
const SongIn = z.object({ title: z.string().min(1).max(120), sourceType: z.enum(['midi', 'tab', 'guitarpro', 'transcription', 'recording']), bpm: z.number().positive().max(400).optional(), tuning: z.array(z.number().int()).min(4).max(8).optional(), notes: z.array(Note).max(20000), isReference: z.boolean().optional() });
const Parts = z.object({ pitch: z.number(), timing: z.number(), vibrato: z.number(), bending: z.number(), dynamics: z.number(), phrasing: z.number() });

export async function songRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.auth);
  app.get('/', async (req) => (await app.db.query('SELECT id, title, source_type, bpm, tuning, is_reference, created_at, jsonb_array_length(notes) AS note_count FROM songs WHERE user_id = $1 ORDER BY created_at DESC', [req.user.sub])).rows);
  app.post('/', async (req, rep) => {
    const b = SongIn.parse(req.body);
    const { rows } = await app.db.query('INSERT INTO songs (user_id, title, source_type, bpm, tuning, notes, is_reference) VALUES ($1,$2,$3,$4,COALESCE($5::smallint[], \'{40,45,50,55,59,64}\'),$6,$7) RETURNING id, title, source_type, bpm, tuning, is_reference, created_at',
      [req.user.sub, b.title, b.sourceType, b.bpm ?? null, b.tuning ?? null, JSON.stringify(b.notes), b.isReference ?? false]);
    return rep.code(201).send(rows[0]);
  });
  app.get('/:id', async (req, rep) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { rows } = await app.db.query('SELECT * FROM songs WHERE id = $1 AND user_id = $2', [id, req.user.sub]);
    return rows[0] ?? rep.code(404).send({ error: 'Låten finns inte.' });
  });
  app.delete('/:id', async (req, rep) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await app.db.query('DELETE FROM songs WHERE id = $1 AND user_id = $2', [id, req.user.sub]);
    return rep.code(204).send();
  });
  app.post('/:id/performances', async (req, rep) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ total: z.number().min(0).max(100), parts: Parts, speed: z.number().positive().max(2).default(1), fromBar: z.number().int().optional(), toBar: z.number().int().optional() }).parse(req.body);
    const own = await app.db.query('SELECT 1 FROM songs WHERE id = $1 AND user_id = $2', [id, req.user.sub]);
    if (!own.rowCount) return rep.code(404).send({ error: 'Låten finns inte.' });
    const { rows } = await app.db.query('INSERT INTO performances (user_id, song_id, from_bar, to_bar, speed, total, parts, level) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [req.user.sub, id, b.fromBar ?? null, b.toBar ?? null, b.speed, b.total, JSON.stringify(b.parts), levelFor(b.total)]);
    return rep.code(201).send(rows[0]);
  });
  app.get('/:id/performances', async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    return (await app.db.query('SELECT * FROM performances WHERE song_id = $1 AND user_id = $2 ORDER BY created_at DESC LIMIT 200', [id, req.user.sub])).rows;
  });
}
