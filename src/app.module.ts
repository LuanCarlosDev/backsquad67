import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { CommonModule } from './common/common.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { MachinesModule } from './modules/machines/machines.module';
import { ProductionModule } from './modules/production/production.module';
import { StopsModule } from './modules/stops/stops.module';
import { OccurrencesModule } from './modules/occurrences/occurrences.module';
import { IndicatorsModule } from './modules/indicators/indicators.module';
import { ShiftsModule } from './modules/shifts/shifts.module';
import { AuditModule } from './modules/audit/audit.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    CommonModule,
    AuthModule,
    UsersModule,
    MachinesModule,
    ProductionModule,
    StopsModule,
    OccurrencesModule,
    IndicatorsModule,
    ShiftsModule,
    AuditModule,
  ],
  controllers: [AppController],
  providers: [],
})
export class AppModule {}
