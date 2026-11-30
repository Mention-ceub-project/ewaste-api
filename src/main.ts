import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { prepararBancoRender } from './prisma/preparar-banco-render';

async function bootstrap() {
  prepararBancoRender();
  const app = await NestFactory.create(AppModule);

  const origensPermitidas = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origem) => origem.trim())
    .filter(Boolean);

  app.enableCors({
    origin: process.env.NODE_ENV === 'development' ? true : origensPermitidas,
    credentials: true,
  });

  const openApi = new DocumentBuilder()
    .setTitle('API E-Waste')
    .setDescription('Autenticação, pontos de coleta, descartes, recebimentos e acompanhamento de impacto.')
    .setVersion('1.0')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, openApi), {
    jsonDocumentUrl: '/docs/openapi.json',
  });

  const port = process.env.PORT ?? 3000;
  // 0.0.0.0 garante que o celular na mesma rede consiga acessar
  await app.listen(port, '0.0.0.0');
  console.log(`API rodando em http://localhost:${port}`);
}
bootstrap();
