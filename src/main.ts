import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  configureApp(app);

  const port = configService.get('PORT') || 3000;
  await app.listen(port);
  console.log(`Aplicação em execução: http://localhost:${port}/api/docs`);
}

if (!process.env.VERCEL) {
  void bootstrap();
}
