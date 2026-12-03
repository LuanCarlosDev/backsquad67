import { Injectable, NotFoundException, ConflictException, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateProductDto, UpdateProductDto } from './products.dto';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async create(dto: CreateProductDto) {
    const existing = await this.prisma.product.findUnique({
      where: { code: dto.code },
    });

    if (existing) throw new ConflictException('Código de produto já cadastrado');

    const created = await this.prisma.product.create({
      data: { code: dto.code, name: dto.name, description: dto.description },
    });
    await this.auditService?.log('Product', created.id, 'CREATE', undefined, created);
    return created;
  }

  async findAll() {
    return this.prisma.product.findMany({
      include: { _count: { select: { productionRecords: true } } },
      orderBy: { code: 'asc' },
    });
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { _count: { select: { productionRecords: true } } },
    });

    if (!product) throw new NotFoundException('Produto não encontrado');

    return product;
  }

  async update(id: string, dto: UpdateProductDto) {
    await this.findOne(id);

    if (dto.code) {
      const existing = await this.prisma.product.findUnique({
        where: { code: dto.code },
      });

      if (existing && existing.id !== id) {
        throw new ConflictException('Código de produto já cadastrado');
      }
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: { code: dto.code, name: dto.name, description: dto.description },
    });
    await this.auditService?.log('Product', id, 'UPDATE', undefined, updated);
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);

    const records = await this.prisma.productionRecord.count({
      where: { productId: id },
    });

    if (records > 0) {
      throw new ConflictException(
        'Produto não pode ser removido: existem apontamentos de produção vinculados',
      );
    }

    const deleted = await this.prisma.product.delete({ where: { id } });
    await this.auditService?.log('Product', id, 'DELETE');
    return deleted;
  }
}
