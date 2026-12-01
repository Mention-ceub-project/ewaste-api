import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { RedefinirSenhaDto } from './dto/auth.schemas';

const VALIDADE_MS = 15 * 60 * 1000;

function resumirCodigo(codigo: string) {
  return createHash('sha256').update(codigo).digest('hex');
}

@Injectable()
export class RecuperacaoSenhaService {
  private readonly logger = new Logger(RecuperacaoSenhaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  solicitar(email: string) {
    const chave = this.config.get<string>('RESEND_API_KEY')?.trim();
    const remetente = this.config.get<string>('RECUPERACAO_REMETENTE')?.trim();
    if (!chave || !remetente) {
      throw new ServiceUnavailableException('A recuperação por email está indisponível.');
    }

    // O tempo de entrega do provedor não faz parte da resposta HTTP.
    void this.enviar(email, chave, remetente).catch(() => {
      this.logger.warn('Falha ao processar solicitação de recuperação.');
    });
    return { message: 'Se houver uma conta com esse email, procure o código na sua caixa de entrada ou no spam.' };
  }

  private async enviar(email: string, chave: string, remetente: string) {
    const codigo = randomBytes(16).toString('hex');
    const hash = resumirCodigo(codigo);
    const agora = new Date();
    const expiraEm = new Date(agora.getTime() + VALIDADE_MS);
    const { count } = await this.prisma.usuario.updateMany({
      where: {
        email,
        OR: [{ recuperacaoExpiraEm: null }, { recuperacaoExpiraEm: { lte: agora } }],
      },
      data: { recuperacaoHash: hash, recuperacaoExpiraEm: expiraEm },
    });
    if (!count) return;

    try {
      const resposta = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: remetente,
          to: [email],
          subject: 'Código para redefinir sua senha do E-Waste',
          text: `Cole este código na tela de recuperação do E-Waste: ${codigo}\n\nO código expira em 15 minutos. Se você não solicitou a troca, ignore este email.`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!resposta.ok) {
        throw new Error('O provedor recusou o envio.');
      }
    } catch {
      await this.prisma.usuario.updateMany({
        where: { email, recuperacaoHash: hash },
        data: { recuperacaoHash: null, recuperacaoExpiraEm: null },
      });
      this.logger.warn('O serviço de email não concluiu o envio de recuperação.');
    }
  }

  async redefinir({ email, codigo, senha }: RedefinirSenhaDto) {
    const where = {
      email,
      recuperacaoHash: resumirCodigo(codigo),
      recuperacaoExpiraEm: { gt: new Date() },
    };
    const usuario = await this.prisma.usuario.findFirst({ where, select: { id: true } });
    if (!usuario) throw new BadRequestException('Código inválido ou expirado.');

    const senhaHash = await bcrypt.hash(senha, 10);
    const { count } = await this.prisma.usuario.updateMany({
      where: { ...where, id: usuario.id, recuperacaoExpiraEm: { gt: new Date() } },
      data: {
        senhaHash,
        recuperacaoHash: null,
        recuperacaoExpiraEm: null,
        tokenVersion: { increment: 1 },
      },
    });
    if (!count) throw new BadRequestException('Código inválido ou expirado.');
    return { message: 'Senha redefinida. Entre com sua nova senha.' };
  }
}
