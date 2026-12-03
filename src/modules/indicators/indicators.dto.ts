import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class IndicatorsQueryDto {
  @ApiProperty({
    example: '2026-11-01',
    description: 'Data inicial inclusiva (AAAA-MM-DD)',
  })
  @IsString()
  @Matches(DATE_ONLY_REGEX, { message: 'from deve estar no formato AAAA-MM-DD' })
  from: string;

  @ApiProperty({
    example: '2026-11-30',
    description: 'Data final inclusiva (AAAA-MM-DD)',
  })
  @IsString()
  @Matches(DATE_ONLY_REGEX, { message: 'to deve estar no formato AAAA-MM-DD' })
  to: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID da máquina' })
  @IsOptional()
  @IsUUID()
  machineId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID do turno' })
  @IsOptional()
  @IsUUID()
  shiftId?: string;
}

// DTO compatível com as rotas de OEE e paradas já existentes na main.
export class OeeQueryDto {
  @ApiPropertyOptional({ description: 'UUID da máquina' })
  @IsOptional()
  @IsUUID()
  machineId?: string;

  @ApiPropertyOptional({ description: 'UUID do turno' })
  @IsOptional()
  @IsUUID()
  shiftId?: string;

  @ApiPropertyOptional({ description: 'Data início (ISO)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Data fim (ISO)' })
  @IsOptional()
  @IsDateString()
  to?: string;
}