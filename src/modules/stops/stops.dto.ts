import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MachineStatus } from "@prisma/client";
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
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
} from "class-validator";

const trimString = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

const toOptionalBoolean = ({
  value,
  obj,
  key,
}: {
  value: unknown;
  obj?: Record<string, unknown>;
  key?: string;
}) => {
  const raw = obj && key ? obj[key] : value;
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw === "boolean") return raw;
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  return raw;
};

export class CreateStopReasonDto {
  @ApiProperty({ example: "Troca de ferramenta (Setup)" })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({
    example: true,
    default: false,
    description: "Indica se o motivo representa uma parada planejada",
  })
  @IsOptional()
  @IsBoolean()
  isPlanned?: boolean;
}

export class UpdateStopReasonDto {
  @ApiPropertyOptional({ example: "Manutenção preventiva programada" })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isPlanned?: boolean;
}

export class QueryStopReasonsDto {
  @ApiPropertyOptional({
    description:
      "Filtrar por paradas planejadas (true) ou não planejadas (false)",
  })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  isPlanned?: boolean;
}

export class CreateMachineStopDto {
  @ApiProperty({
    example: "b3b0c1f4-0a5e-4a53-9a3e-2f3a1c0d9e11",
    description: "UUID da máquina",
  })
  @IsUUID()
  machineId: string;

  @ApiProperty({
    example: "c4a1d2e5-1b6f-4b64-8b4f-3e4b2d1e0f22",
    description: "UUID do motivo de parada",
  })
  @IsUUID()
  reasonId: string;

  @ApiPropertyOptional({
    example: "2026-11-11T08:00:00.000Z",
    description: "Data/hora de início da parada (padrão: agora)",
  })
  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @ApiPropertyOptional({
    example: "2026-11-11T08:45:00.000Z",
    description:
      "Data/hora de término (apenas para registro retroativo de parada já concluída)",
  })
  @IsOptional()
  @IsDateString()
  finishedAt?: string;

  @ApiPropertyOptional({
    description:
      "Se omitido, herda automaticamente o valor isPlanned do motivo de parada",
  })
  @IsOptional()
  @IsBoolean()
  isPlanned?: boolean;

  @ApiPropertyOptional({
    example: "Aguardando peça de reposição do almoxarifado.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class FinishMachineStopDto {
  @ApiPropertyOptional({
    example: "2026-11-11T09:15:00.000Z",
    description: "Data/hora de término da parada (padrão: agora)",
  })
  @IsOptional()
  @IsDateString()
  finishedAt?: string;

  @ApiPropertyOptional({
    example: "Substituição do rolamento concluída e máquina testada.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @ApiPropertyOptional({
    enum: MachineStatus,
    default: MachineStatus.RUNNING,
    description:
      "Status para o qual a máquina deve retornar após o término da parada",
  })
  @IsOptional()
  @IsEnum(MachineStatus)
  machineStatusAfterFinish?: MachineStatus;
}

export class UpdateMachineStopDto {
  @ApiPropertyOptional({ description: "UUID do motivo de parada" })
  @IsOptional()
  @IsUUID()
  reasonId?: string;

  @ApiPropertyOptional({ description: "Indica se a parada foi planejada" })
  @IsOptional()
  @IsBoolean()
  isPlanned?: boolean;

  @ApiPropertyOptional({ example: "Observação atualizada da parada" })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  @ApiPropertyOptional({ example: "2026-11-11T08:00:00.000Z" })
  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @ApiPropertyOptional({ example: "2026-11-11T08:30:00.000Z" })
  @IsOptional()
  @IsDateString()
  finishedAt?: string;
}

export class QueryMachineStopsDto {
  @ApiPropertyOptional({ description: "Filtrar por UUID da máquina" })
  @IsOptional()
  @IsUUID()
  machineId?: string;

  @ApiPropertyOptional({ description: "Filtrar por UUID do motivo de parada" })
  @IsOptional()
  @IsUUID()
  reasonId?: string;

  @ApiPropertyOptional({
    description: "Filtrar por parada planejada (true/false)",
  })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  isPlanned?: boolean;

  @ApiPropertyOptional({
    description:
      "Filtrar por paradas em aberto (true) ou já finalizadas (false)",
  })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    example: "2026-11-01T00:00:00.000Z",
    description: "Paradas iniciadas a partir de",
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    example: "2026-11-30T23:59:59.999Z",
    description: "Paradas iniciadas até",
  })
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
