import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.setGlobalPrefix('api');

  app.enableCors({
    origin: configService.get('FRONTEND_URL') || '*',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Squad67 API - Monitoramento Operacional')
    .setDescription('API do Módulo de Monitoramento Operacional (SSA Distribuidora)')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Informe o accessToken obtido no login',
      },
      'bearer',
    )
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Informe o refreshToken obtido no login (usado em /api/auth/refresh)',
      },
      'refresh-bearer',
    )
    .addTag('Auth', 'Autenticação e perfil')
    .addTag('User', 'Consulta de usuários')
    .addTag('Machines', 'Gerenciamento e status de máquinas')
    .addTag('Production', 'Turnos, produtos e apontamento de produção')
    .addTag('Stops', 'Motivos e registro de paradas de máquina')
    .addTag('Occurrences', 'Ocorrências de chão de fábrica')
    .addTag('Indicators', 'Indicadores operacionais (OEE)')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const port = configService.get('PORT') || 3000;
  await app.listen(port);
  console.log(`Aplicação em execução: http://localhost:${port}/api/docs`);
}
bootstrap();
