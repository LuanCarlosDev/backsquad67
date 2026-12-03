import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OccurrenceSeverity, OccurrenceStatus, OccurrenceType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Remove espaços nas pontas; valores que não são string passam intactos para o @IsString validar. */
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateOccurrenceDto {
  @ApiProperty({ example: 'b3b0c1f4-0a5e-4a53-9a3e-2f3a1c0d9e11' })
  @IsUUID()
  machineId: string;

  @ApiProperty({ enum: OccurrenceType, example: OccurrenceType.MAINTENANCE })
  @IsEnum(OccurrenceType)
  type: OccurrenceType;

  @ApiProperty({ enum: OccurrenceSeverity, example: OccurrenceSeverity.HIGH })
  @IsEnum(OccurrenceSeverity)
  severity: OccurrenceSeverity;

  @ApiProperty({ example: 'Vazamento de óleo na prensa' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @ApiPropertyOptional({ example: 'Vazamento identificado no cilindro hidráulico principal.' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    example: '2026-11-10T08:30:00.000Z',
    description: 'Quando ocorreu (padrão: agora). Não pode ser uma data futura.',
  })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}

export class UpdateOccurrenceDto {
  @ApiPropertyOptional({
    example: 'b3b0c1f4-0a5e-4a53-9a3e-2f3a1c0d9e11',
    description: 'Corrige a máquina da ocorrência (a nova máquina precisa existir)',
  })
  @IsOptional()
  @IsUUID()
  machineId?: string;

  @ApiPropertyOptional({ enum: OccurrenceType })
  @IsOptional()
  @IsEnum(OccurrenceType)
  type?: OccurrenceType;

  @ApiPropertyOptional({ enum: OccurrenceSeverity })
  @IsOptional()
  @IsEnum(OccurrenceSeverity)
  severity?: OccurrenceSeverity;

  @ApiPropertyOptional({ example: 'Vazamento de óleo na prensa 02' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    example: '2026-11-10T08:30:00.000Z',
    description: 'Não pode ser uma data futura',
  })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}

export class UpdateOccurrenceStatusDto {
  @ApiProperty({ enum: OccurrenceStatus, example: OccurrenceStatus.IN_PROGRESS })
  @IsEnum(OccurrenceStatus)
  status: OccurrenceStatus;
}

export class QueryOccurrencesDto {
  @ApiPropertyOptional({ description: 'Filtrar por máquina' })
  @IsOptional()
  @IsUUID()
  machineId?: string;

  @ApiPropertyOptional({ enum: OccurrenceType })
  @IsOptional()
  @IsEnum(OccurrenceType)
  type?: OccurrenceType;

  @ApiPropertyOptional({ enum: OccurrenceSeverity })
  @IsOptional()
  @IsEnum(OccurrenceSeverity)
  severity?: OccurrenceSeverity;

  @ApiPropertyOptional({ enum: OccurrenceStatus })
  @IsOptional()
  @IsEnum(OccurrenceStatus)
  status?: OccurrenceStatus;

  @ApiPropertyOptional({ example: '2026-11-01T00:00:00.000Z', description: 'Ocorrências a partir de' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30T23:59:59.999Z', description: 'Ocorrências até' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
