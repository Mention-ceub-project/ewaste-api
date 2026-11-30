import { createHash } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoDeTeste, criarApp, limparBanco } from './helpers/app';
import { comToken } from './helpers/cenario';

describe('Recuperação de senha', () => {
  const email = 'recuperacao@example.test';
  const antiga = 'senha-antiga-123';
  const nova = 'senha-nova-456';
  let ctx: ContextoDeTeste;
  let token: string;

  beforeAll(async () => {
    ctx = await criarApp();
  });

  beforeEach(async () => {
    await limparBanco(ctx.prisma);
    vi.stubEnv('RESEND_API_KEY', 'chave-de-teste');
    vi.stubEnv('RECUPERACAO_REMETENTE', 'conta@example.test');
    const { body } = await ctx.http().post('/auth/register')
      .send({ nomeCompleto: 'Pessoa Teste', email, senha: antiga })
      .expect(201);
    token = body.accessToken;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  async function emitirCodigo() {
    const enviarEmail = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', enviarEmail);
    const resposta = await ctx.http().post('/auth/recuperar-senha').send({ email }).expect(202);
    await vi.waitFor(() => expect(enviarEmail).toHaveBeenCalledTimes(1));
    const campos = JSON.parse(enviarEmail.mock.calls[0][1]?.body as string);
    expect(campos.to).toEqual([email]);
    const codigo = campos.text.match(/\b[a-f0-9]{32}\b/)?.[0];
    expect(codigo).toBeDefined();
    expect(resposta.body).toEqual({ message: expect.any(String) });
    expect(resposta.body.message).not.toContain(codigo);
    if (!codigo) throw new Error('O código não chegou ao provedor de teste.');
    return { codigo, resposta, enviarEmail };
  }

  it('envia o código uma vez, persiste somente seu hash e usa resposta genérica', async () => {
    const { codigo, resposta, enviarEmail } = await emitirCodigo();
    const conta = await ctx.prisma.usuario.findUniqueOrThrow({ where: { email } });
    expect(conta.recuperacaoHash).toBe(createHash('sha256').update(codigo).digest('hex'));
    expect(conta.recuperacaoExpiraEm?.getTime()).toBeGreaterThan(Date.now());

    const desconhecida = await ctx.http().post('/auth/recuperar-senha')
      .send({ email: 'desconhecida@example.test' }).expect(202);
    expect(desconhecida.body).toEqual(resposta.body);
    await ctx.http().post('/auth/recuperar-senha').send({ email }).expect(202);
    expect(enviarEmail).toHaveBeenCalledTimes(1);
  });

  it('consome o código em uma operação e invalida a senha e a sessão antigas', async () => {
    const { codigo } = await emitirCodigo();
    const redefinir = () => ctx.http().post('/auth/redefinir-senha').send({ email, codigo, senha: nova });
    const respostas = await Promise.all([redefinir(), redefinir()]);
    expect(respostas.map((resposta) => resposta.status).sort()).toEqual([200, 400]);
    await redefinir().expect(400);
    await ctx.http().get('/auth/me').set(comToken(token)).expect(401);
    await ctx.http().post('/auth/login').send({ email, senha: antiga }).expect(401);
    await ctx.http().post('/auth/login').send({ email, senha: nova }).expect(200);
  });

  it('rejeita código expirado e preserva a sessão atual', async () => {
    const { codigo } = await emitirCodigo();
    await ctx.prisma.usuario.update({
      where: { email },
      data: { recuperacaoExpiraEm: new Date(Date.now() - 1000) },
    });
    await ctx.http().post('/auth/redefinir-senha').send({ email, codigo, senha: nova }).expect(400);
    await ctx.http().get('/auth/me').set(comToken(token)).expect(200);
  });

  it('indica indisponibilidade quando o envio ainda não está configurado', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    await ctx.http().post('/auth/recuperar-senha').send({ email }).expect(503);
  });
});
