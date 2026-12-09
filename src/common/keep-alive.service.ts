import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// Executa a cada 12 horas (em milissegundos) para evitar que o Supabase pause por inatividade (limite de 7 dias)
const KEEP_ALIVE_INTERVAL_MS = 12 * 60 * 60 * 1000;

@Injectable()
export class KeepAliveService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KeepAliveService.name);
  private intervalRef: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.VERCEL) {
      return;
    }

    this.intervalRef = setInterval(() => {
      void this.pingDatabase();
    }, KEEP_ALIVE_INTERVAL_MS);

    // Permite que o processo encerre normalmente (ex: em testes) sem ficar preso pelo timer
    this.intervalRef.unref();

    this.logger.log('Job de keep-alive do banco (Supabase) agendado para rodar a cada 12 horas.');
  }

  onModuleDestroy() {
    if (this.intervalRef) {
      clearInterval(this.intervalRef);
      this.intervalRef = null;
    }
  }

  async pingDatabase(): Promise<void> {
    try {
      await this.prisma.role.count();
      this.logger.log('Keep-alive do banco executado com sucesso.');
    } catch (error) {
      this.logger.error(
        'Falha ao executar o keep-alive do banco de dados',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
