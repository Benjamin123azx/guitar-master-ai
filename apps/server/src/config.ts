export interface Config { databaseUrl: string; jwtSecret: string; port: number; corsOrigin: string; anthropicKey?: string; anthropicModel: string; webDist?: string }
export function loadConfig(env = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL saknas. Kopiera apps/server/.env.example till .env.');
  const jwtSecret = env.JWT_SECRET ?? '';
  if (jwtSecret.length < 16) throw new Error('JWT_SECRET måste vara minst 16 tecken.');
  return {
    databaseUrl, jwtSecret, port: Number(env.PORT ?? 3001), corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    anthropicKey: env.ANTHROPIC_API_KEY || undefined, anthropicModel: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', webDist: env.WEB_DIST || undefined,
  };
}
