import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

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
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'boolean') return raw;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return raw;
};

export class QueryUsersDto {
  @ApiPropertyOptional({
    description: 'Filtrar por status ativo (true) ou inativo (false)',
  })
  @IsOptional()
  @Transform(toOptionalBoolean)
  @IsBoolean()
  isActive?: boolean;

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

export class FindUserByEmailDto {
  @ApiProperty({
    example: 'operador@squad67.com',
    description: 'E-mail do usuário',
  })
  @Transform(trimString)
  @IsEmail()
  @IsNotEmpty()
  email: string;
}

export class FindUserByNameDto {
  @ApiProperty({
    example: 'João',
    description: 'Nome (ou parte do nome) do usuário',
  })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;
}

export class FindUserByIdDto {
  @ApiProperty({
    example: 'b3b0c1f4-0a5e-4a53-9a3e-2f3a1c0d9e11',
    description: 'UUID do usuário',
  })
  @IsUUID()
  id: string;
}

export class UpdateUserAccessDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/**
 * Atualização parcial dos dados do usuário. Todos os campos são opcionais:
 * apenas os informados são alterados. Usado tanto no update geral quanto
 * em fluxos pontuais (ex.: redefinição de senha via "esqueci minha senha").
 */
export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'João Silva', minLength: 2, maxLength: 255 })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ example: 'joao@squad67.com' })
  @IsOptional()
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: 'novaSenha123', minLength: 6 })
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;
}
