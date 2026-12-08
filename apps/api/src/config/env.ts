import { z } from 'zod';

/** Environment is validated once at boot; the app refuses to start on bad config. */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((s) =>
        s
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    /** HMAC key for hashing refresh tokens at rest. */
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    ACCESS_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      if (/change-me/i.test(env[key])) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'still the example value; generate a random secret' });
      }
    }
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'must differ from JWT_ACCESS_SECRET' });
    }
    // Plain http is only allowed for local testing of a production build.
    if (env.CORS_ORIGINS.some((o) => o === '*' || (o.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)))) {
      ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'use explicit https:// origins in production' });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  // On Vercel (which sets VERCEL=1) the API always runs in production mode: secure cookies and the
  // production checks above. Don't rely on NODE_ENV being set there; refuse any other mode.
  if (raw.VERCEL) {
    if (raw.NODE_ENV && raw.NODE_ENV !== 'production') {
      throw new Error(`Invalid environment configuration:\n  - NODE_ENV: must be production on Vercel (got ${JSON.stringify(raw.NODE_ENV)})`);
    }
    raw = { ...raw, NODE_ENV: 'production' };
  }
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}
