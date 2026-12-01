import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor() {
    // O Neon grátis desliga o banco sem uso e leva alguns segundos para voltar.
    // Os limites padrão (2 s para conseguir conexão, 5 s no total) derrubavam
    // a confirmação de entrega enquanto o banco acordava.
    super({ transactionOptions: { maxWait: 10_000, timeout: 15_000 } });
  }

  async onModuleInit() {
    await this.$connect();
  }
}
