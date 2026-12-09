import type { IncomingMessage, ServerResponse } from 'http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => void;

let cachedHandler: RequestHandler | null = null;
let initPromise: Promise<RequestHandler> | null = null;

async function getHandler(): Promise<RequestHandler> {
  if (cachedHandler) {
    return cachedHandler;
  }

  if (!initPromise) {
    initPromise = (async () => {
      const app = await NestFactory.create(AppModule);
      configureApp(app);
      await app.init();
      cachedHandler = app.getHttpAdapter().getInstance() as RequestHandler;
      return cachedHandler;
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
  }

  return initPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const expressHandler = await getHandler();
  return expressHandler(req, res);
}
