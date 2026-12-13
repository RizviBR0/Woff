import { existsSync } from 'node:fs';

export function fixtureConfig(env) {
  const local = value => {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        url.pathname !== '/' || url.username || url.password || url.search || url.hash) {
      throw new Error('Only loopback origins are accepted for performance writes');
    }
    return url.origin;
  };
  const id = env.WOFF_PERFORMANCE_FIXTURE;
  if (!/^[a-z0-9-]{8,64}$/.test(id || '') || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('Supply an explicit disposable fixture and local service key in .env.performance.local');
  }
  const base = local(env.PERFORMANCE_URL);
  const api = local(env.NEXT_PUBLIC_SUPABASE_URL);
  return { base, api, expected: id + '@' + api };
}

export async function verifiedFixture() {
  if (existsSync('.env.performance.local')) process.loadEnvFile('.env.performance.local');
  const { base, expected } = fixtureConfig(process.env);
  const response = await fetch(base, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok || response.headers.get('x-woff-fixture') !== expected) {
    throw new Error('The running app did not confirm the disposable Supabase fixture');
  }
  return base;
}
