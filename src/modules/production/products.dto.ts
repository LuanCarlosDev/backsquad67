import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'SKU-001', description: 'Código único do produto' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ example: 'Caixa 500ml', description: 'Nome do produto' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    example: 'Embalagem primária',
    description: 'Descrição do produto',
  })
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateProductDto extends PartialType(CreateProductDto) {}
