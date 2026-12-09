import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

function buildAllowedOrigins(frontendUrl?: string): string[] {
  const defaults = [
    'http://localhost:3000',
    'http://localhost:3001',
    'https://frontsquad67.vercel.app',
  ];

  const configured = (frontendUrl || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  return Array.from(new Set([...defaults, ...configured]));
}

export function configureApp(app: INestApplication): void {
  const configService = app.get(ConfigService);
  const allowedOrigins = buildAllowedOrigins(configService.get<string>('FRONTEND_URL'));
  const vercelPreviewPattern = /^https:\/\/frontsquad67(-[a-z0-9-]+)?\.vercel\.app$/i;

  app.setGlobalPrefix('api', {
    exclude: [{ path: '/', method: RequestMethod.GET }],
  });

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.includes(normalized) || vercelPreviewPattern.test(normalized)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origem não permitida pelo CORS: ${origin}`), false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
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
}
