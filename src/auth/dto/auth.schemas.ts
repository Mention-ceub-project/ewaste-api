import { z } from 'zod';
import { PapelUsuario } from '@prisma/client';

export const registrarSchema = z.object({
  nomeCompleto: z.string().min(2, 'O nome deve ter pelo menos 2 caracteres'),
  email: z.string().email('Email inválido'),
  senha: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres'),
  telefone: z.string().min(8, 'Telefone inválido').max(20).optional(),
  papel: z.literal(PapelUsuario.DESCARTADOR).default(PapelUsuario.DESCARTADOR),
});

export const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  senha: z.string().min(1, 'A senha é obrigatória'),
});

export type RegistrarDto = z.infer<typeof registrarSchema>;
export type LoginDto = z.infer<typeof loginSchema>;

export const solicitarRecuperacaoSchema = z.object({
  email: z.string().trim().email('Email inválido').max(254),
});

export const redefinirSenhaSchema = solicitarRecuperacaoSchema.extend({
  codigo: z.string().trim().toLowerCase().regex(/^[a-f0-9]{32}$/, 'Código inválido'),
  senha: z.string()
    .min(6, 'A senha deve ter pelo menos 6 caracteres')
    .refine((senha) => Buffer.byteLength(senha, 'utf8') <= 72, 'A senha deve ter até 72 bytes'),
});

export type RedefinirSenhaDto = z.infer<typeof redefinirSenhaSchema>;
