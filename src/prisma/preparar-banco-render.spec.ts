import { describe, expect, it } from 'vitest';
import { conexaoDiretaNoRender } from './preparar-banco-render';

describe('conexão de migração no Render', () => {
  it('deriva a conexão direta do mesmo banco e preserva os parâmetros do Neon', () => {
    const url = conexaoDiretaNoRender(
      'postgresql://usuario:senha%2B@ep-verde-pooler.us-east-1.aws.neon.tech/ewaste?sslmode=require&pgbouncer=true&schema=public',
    );
    expect(url).toBe(
      'postgresql://usuario:senha%2B@ep-verde.us-east-1.aws.neon.tech/ewaste?sslmode=require&schema=public',
    );
  });

  it('mantém o servidor e os parâmetros de um PostgreSQL fora do Neon', () => {
    const url = 'postgresql://usuario:senha@postgres-pooler.interno/ewaste?sslmode=require';
    expect(conexaoDiretaNoRender(url)).toBe(url);
  });
});
