import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsDateString } from 'class-validator';

export class CreateShiftDto {
  @ApiProperty({ example: 'Turno A', description: 'Nome do turno' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: '2026-01-01T06:00:00.000Z',
    description: 'Início do turno (ISO 8601)',
  })
  @IsDateString()
  startTime: string;

  @ApiProperty({
    example: '2026-01-01T14:00:00.000Z',
    description: 'Fim do turno (ISO 8601)',
  })
  @IsDateString()
  endTime: string;
}
