import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { ProductsService } from './products.service';
import { PrismaService } from '../../common/prisma.service';

const PRODUCT_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

const mockProduct = {
  id: PRODUCT_ID,
  code: 'SKU-001',
  name: 'Caixa 500ml',
  description: 'Embalagem primária',
  _count: { productionRecords: 0 },
};

const prismaMock = {
  product: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  productionRecord: {
    count: jest.fn(),
  },
};

describe('ProductsService', () => {
  let service: ProductsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    jest.clearAllMocks();
  });

  describe('create', () => {
    const dto = { code: 'SKU-001', name: 'Caixa 500ml', description: 'Embalagem primária' };

    it('cria produto com dados válidos', async () => {
      prismaMock.product.findUnique.mockResolvedValue(null);
      prismaMock.product.create.mockResolvedValue(mockProduct);

      const result = await service.create(dto);

      expect(result).toEqual(mockProduct);
      expect(prismaMock.product.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ code: 'SKU-001' }) }),
      );
    });

    it('lança ConflictException quando código já existe', async () => {
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      expect(prismaMock.product.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('retorna lista de produtos ordenada por código', async () => {
      prismaMock.product.findMany.mockResolvedValue([mockProduct]);

      const result = await service.findAll();

      expect(result).toEqual([mockProduct]);
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { code: 'asc' } }),
      );
    });
  });

  describe('findOne', () => {
    it('retorna o produto quando encontrado', async () => {
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);

      const result = await service.findOne(PRODUCT_ID);

      expect(result).toEqual(mockProduct);
    });

    it('lança NotFoundException quando produto não existe', async () => {
      prismaMock.product.findUnique.mockResolvedValue(null);

      await expect(service.findOne(PRODUCT_ID)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('atualiza produto com dados válidos', async () => {
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);
      prismaMock.product.update.mockResolvedValue({ ...mockProduct, name: 'Caixa 1L' });

      const result = await service.update(PRODUCT_ID, { name: 'Caixa 1L' });

      expect(result.name).toBe('Caixa 1L');
    });

    it('lança NotFoundException quando produto não existe', async () => {
      prismaMock.product.findUnique.mockResolvedValue(null);

      await expect(service.update(PRODUCT_ID, { name: 'Caixa 1L' })).rejects.toThrow(NotFoundException);
    });

    it('lança ConflictException quando novo código já pertence a outro produto', async () => {
      const outroId = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
      // primeiro findUnique (findOne) encontra o produto atual
      prismaMock.product.findUnique
        .mockResolvedValueOnce(mockProduct)
        // segundo findUnique (verificação de código) encontra outro produto com o mesmo código
        .mockResolvedValueOnce({ ...mockProduct, id: outroId });

      await expect(service.update(PRODUCT_ID, { code: 'SKU-002' })).rejects.toThrow(ConflictException);
    });

    it('permite atualizar o código para o mesmo valor do próprio produto', async () => {
      prismaMock.product.findUnique
        .mockResolvedValueOnce(mockProduct)
        .mockResolvedValueOnce(mockProduct); // mesmo id — não é conflito
      prismaMock.product.update.mockResolvedValue(mockProduct);

      const result = await service.update(PRODUCT_ID, { code: 'SKU-001' });

      expect(result).toEqual(mockProduct);
      expect(prismaMock.product.update).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('remove produto sem apontamentos vinculados', async () => {
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);
      prismaMock.productionRecord.count.mockResolvedValue(0);
      prismaMock.product.delete.mockResolvedValue(mockProduct);

      const result = await service.remove(PRODUCT_ID);

      expect(result).toEqual(mockProduct);
      expect(prismaMock.product.delete).toHaveBeenCalledWith({ where: { id: PRODUCT_ID } });
    });

    it('lança NotFoundException quando produto não existe', async () => {
      prismaMock.product.findUnique.mockResolvedValue(null);

      await expect(service.remove(PRODUCT_ID)).rejects.toThrow(NotFoundException);
    });

    it('lança ConflictException quando há apontamentos vinculados', async () => {
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);
      prismaMock.productionRecord.count.mockResolvedValue(3);

      await expect(service.remove(PRODUCT_ID)).rejects.toThrow(ConflictException);
      expect(prismaMock.product.delete).not.toHaveBeenCalled();
    });
  });
});
