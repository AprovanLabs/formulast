import { type Config, type Env, readConfig } from '../../apps/server/src/config';

/**
 * Settings for running the image on Vercel, which sends every hostname to one
 * port through its own proxy. This is the only code that knows about Vercel.
 */
export function vercelConfig(env: Env): Config {
  for (const name of ['PUBLIC_ORIGIN', 'FRAME_ORIGIN'])
    if (!env[name]?.startsWith('https://'))
      throw new Error(`Set ${name} to an https origin in the Vercel project's settings`);
  const config = readConfig({ ...env, HOST: '0.0.0.0', FRAME_PORT: env.PORT || '3800' });
  // Vercel overwrites this header, so clients can't choose their own address.
  return { ...config, port: config.framePort, clientHeader: 'x-vercel-forwarded-for' };
}
