/**
 * Valfri språkmodell ovanpå de mätta värdena. Utan ANTHROPIC_API_KEY svarar endpointen 501 och appen
 * använder bara de inbyggda reglerna. Modellen får bara siffror och regelråd, aldrig ljud.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const In = z.object({
  exercise: z.string().max(200),
  measurements: z.record(z.string(), z.number()).refine((r) => Object.keys(r).length <= 40),
  ruleFeedback: z.array(z.string().max(300)).max(20),
});

export async function coachRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.auth);
  app.post('/feedback', async (req, rep) => {
    const b = In.parse(req.body);
    if (!app.config.anthropicKey) return rep.code(501).send({ error: 'Ingen AI-nyckel är inlagd på servern. De inbyggda råden fungerar ändå.' });
    const prompt = `Du är en erfaren gitarrlärare. Eleven är nybörjare på musiktermer, så förklara enkelt på svenska.
Övning: ${b.exercise}
Mätvärden: ${JSON.stringify(b.measurements)}
Regelbaserade observationer: ${b.ruleFeedback.join(' | ')}
Ge högst tre korta, konkreta råd för nästa genomspelning. Hitta inte på mätvärden som inte finns ovan.`;
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': app.config.anthropicKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: app.config.anthropicModel, max_tokens: 400, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) return rep.code(502).send({ error: 'AI-tjänsten svarade inte.' });
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    return { text: (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim() };
  });
}
