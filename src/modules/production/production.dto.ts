import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsUUID, IsInt, IsOptional, Min } from 'class-validator';

export class CreateProductionRecordDto {
  @ApiProperty({ description: 'UUID da máquina' })
  @IsUUID()
  machineId: string;

  @ApiProperty({ description: 'UUID do turno' })
  @IsUUID()
  shiftId: string;

  @ApiProperty({ description: 'UUID do produto' })
  @IsUUID()
  productId: string;

  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(0)
  quantity: number;

  @ApiPropertyOptional({ example: 95 })
  @IsOptional()
  @IsInt()
  @Min(0)
  goodQuantity?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  rejectQuantity?: number;
}

export class UpdateProductionRecordDto extends PartialType(CreateProductionRecordDto) {}
