import { spawnSync } from 'node:child_process';

/** A URL pooled do Neon usa "-pooler" no primeiro rótulo do host. */
export function conexaoDiretaNoRender(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  if (url.hostname.endsWith('.neon.tech')) {
    url.hostname = url.hostname.replace(/-pooler\./, '.');
    url.searchParams.delete('pgbouncer');
  }
  return url.toString();
}

export function prepararBancoRender() {
  if (process.env.RENDER !== 'true' || process.env.IS_PULL_REQUEST === 'true') return;

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('Configure DATABASE_URL no serviço do Render.');
  if (!process.env.DIRECT_URL?.trim()) {
    process.env.DIRECT_URL = conexaoDiretaNoRender(databaseUrl);
  }

  const prisma = require.resolve('prisma/build/index.js');
  const resultado = spawnSync(process.execPath, [prisma, 'migrate', 'deploy'], {
    stdio: 'inherit',
  });
  if (resultado.error) throw resultado.error;
  if (resultado.status !== 0) {
    throw new Error('O Prisma não concluiu as migrações. Consulte o log de deploy do Render.');
  }
}
