import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export enum MachineStatusInput {
  RUNNING = 'RUNNING',
  STOPPED = 'STOPPED',
  MAINTENANCE = 'MAINTENANCE',
  OFFLINE = 'OFFLINE',
}

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateMachineDto {
  @ApiProperty({ example: 'MAQ-001' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  code: string;

  @ApiProperty({ example: 'Prensa hidráulica' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Estamparia' })
  @IsOptional()
  @IsString()
  sector?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  model?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  manufacturer?: string | null;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 2147483647,
    type: 'integer',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  capacity?: number | null;

  @ApiPropertyOptional({
    enum: MachineStatusInput,
    default: MachineStatusInput.STOPPED,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(MachineStatusInput)
  status?: MachineStatusInput;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Observações sobre a máquina',
  })
  @IsOptional()
  @IsString()
  notes?: string | null;
}

export class UpdateMachineDto extends PartialType(CreateMachineDto, {
  skipNullProperties: false,
}) {}

export class UpdateMachineStatusDto {
  @ApiProperty({ enum: MachineStatusInput })
  @IsEnum(MachineStatusInput)
  status: MachineStatusInput;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  shiftId?: string;
}
