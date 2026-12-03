import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { ProductionService } from './production.service';
import { PrismaService } from '../../common/prisma.service';

const MACHINE_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const SHIFT_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const PRODUCT_ID = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const RECORD_ID = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const USER_ID = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

const mockMachine = { id: MACHINE_ID, code: 'MAQ-001', name: 'Torno CNC' };
const mockShift = { id: SHIFT_ID, name: 'Manhã' };
const mockProduct = { id: PRODUCT_ID, code: 'SKU-001', name: 'Caixa 500ml' };
const mockRecord = {
  id: RECORD_ID,
  machineId: MACHINE_ID,
  shiftId: SHIFT_ID,
  productId: PRODUCT_ID,
  quantity: 100,
  goodQuantity: 95,
  rejectQuantity: 5,
  recordedById: USER_ID,
  recordedAt: new Date(),
  machine: mockMachine,
  shift: mockShift,
  product: mockProduct,
};

const prismaMock = {
  machine: { findUnique: jest.fn() },
  shift: { findUnique: jest.fn() },
  product: { findUnique: jest.fn() },
  productionRecord: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};

describe('ProductionService', () => {
  let service: ProductionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductionService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ProductionService>(ProductionService);
    jest.clearAllMocks();
  });

  describe('create', () => {
    const dto = {
      machineId: MACHINE_ID,
      shiftId: SHIFT_ID,
      productId: PRODUCT_ID,
      quantity: 100,
      goodQuantity: 95,
      rejectQuantity: 5,
    };

    it('cria um registro de produção com dados válidos', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(mockMachine);
      prismaMock.shift.findUnique.mockResolvedValue(mockShift);
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);
      prismaMock.productionRecord.create.mockResolvedValue(mockRecord);

      const result = await service.create(dto, USER_ID);

      expect(result).toEqual(mockRecord);
      expect(prismaMock.productionRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ recordedById: USER_ID, quantity: 100 }),
        }),
      );
    });

    it('lança NotFoundException quando máquina não existe', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(null);

      await expect(service.create(dto, USER_ID)).rejects.toThrow(NotFoundException);
    });

    it('lança NotFoundException quando turno não existe', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(mockMachine);
      prismaMock.shift.findUnique.mockResolvedValue(null);

      await expect(service.create(dto, USER_ID)).rejects.toThrow(NotFoundException);
    });

    it('lança NotFoundException quando produto não existe', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(mockMachine);
      prismaMock.shift.findUnique.mockResolvedValue(mockShift);
      prismaMock.product.findUnique.mockResolvedValue(null);

      await expect(service.create(dto, USER_ID)).rejects.toThrow(NotFoundException);
    });

    it('lança BadRequestException quando boas + rejeitadas excedem o total', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(mockMachine);
      prismaMock.shift.findUnique.mockResolvedValue(mockShift);
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);

      const invalidDto = { ...dto, goodQuantity: 90, rejectQuantity: 20 };
      await expect(service.create(invalidDto, USER_ID)).rejects.toThrow(BadRequestException);
    });

    it('usa quantity como goodQuantity quando goodQuantity não é informado', async () => {
      prismaMock.machine.findUnique.mockResolvedValue(mockMachine);
      prismaMock.shift.findUnique.mockResolvedValue(mockShift);
      prismaMock.product.findUnique.mockResolvedValue(mockProduct);
      prismaMock.productionRecord.create.mockResolvedValue(mockRecord);

      const dtoSemBoas = { machineId: MACHINE_ID, shiftId: SHIFT_ID, productId: PRODUCT_ID, quantity: 100 };
      await service.create(dtoSemBoas, USER_ID);

      expect(prismaMock.productionRecord.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ goodQuantity: 100, rejectQuantity: 0 }),
        }),
      );
    });
  });

  describe('findAll', () => {
    it('retorna lista de registros', async () => {
      prismaMock.productionRecord.findMany.mockResolvedValue([mockRecord]);

      const result = await service.findAll();

      expect(result).toEqual([mockRecord]);
      expect(prismaMock.productionRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { recordedAt: 'desc' } }),
      );
    });

    it('aplica filtros quando informados', async () => {
      prismaMock.productionRecord.findMany.mockResolvedValue([mockRecord]);

      await service.findAll({ machineId: MACHINE_ID });

      expect(prismaMock.productionRecord.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { machineId: MACHINE_ID } }),
      );
    });
  });

  describe('findOne', () => {
    it('retorna o registro quando encontrado', async () => {
      prismaMock.productionRecord.findUnique.mockResolvedValue(mockRecord);

      const result = await service.findOne(RECORD_ID);

      expect(result).toEqual(mockRecord);
    });

    it('lança NotFoundException quando registro não existe', async () => {
      prismaMock.productionRecord.findUnique.mockResolvedValue(null);

      await expect(service.findOne(RECORD_ID)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('atualiza o registro com dados válidos', async () => {
      prismaMock.productionRecord.findUnique.mockResolvedValue(mockRecord);
      prismaMock.productionRecord.update.mockResolvedValue({ ...mockRecord, quantity: 110 });

      const result = await service.update(RECORD_ID, { quantity: 110 });

      expect(result.quantity).toBe(110);
    });

    it('lança NotFoundException quando registro não existe', async () => {
      prismaMock.productionRecord.findUnique.mockResolvedValue(null);

      await expect(service.update(RECORD_ID, { quantity: 110 })).rejects.toThrow(NotFoundException);
    });

    it('lança BadRequestException quando boas + rejeitadas excedem o total do registro', async () => {
      prismaMock.productionRecord.findUnique.mockResolvedValue(mockRecord); // quantity: 100

      await expect(
        service.update(RECORD_ID, { goodQuantity: 80, rejectQuantity: 30 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('remove o registro existente', async () => {
      prismaMock.productionRecord.findUnique.mockResolvedValue(mockRecord);
      prismaMock.productionRecord.delete.mockResolvedValue(mockRecord);

      const result = await service.remove(RECORD_ID);

      expect(result).toEqual(mockRecord);
      expect(prismaMock.productionRecord.delete).toHaveBeenCalledWith({ where: { id: RECORD_ID } });
    });

    it('lança NotFoundException quando registro não existe', async () => {
      prismaMock.productionRecord.findUnique.mockResolvedValue(null);

      await expect(service.remove(RECORD_ID)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getShiftSummary', () => {
    it('calcula corretamente os totais do turno', async () => {
      prismaMock.productionRecord.findMany.mockResolvedValue([
        { ...mockRecord, machineId: MACHINE_ID, quantity: 100, goodQuantity: 90, rejectQuantity: 10, machine: mockMachine, product: mockProduct },
        { ...mockRecord, machineId: MACHINE_ID, quantity: 50, goodQuantity: 50, rejectQuantity: 0, machine: mockMachine, product: mockProduct },
      ]);

      const result = await service.getShiftSummary(SHIFT_ID);

      expect(result.totalQuantity).toBe(150);
      expect(result.totalGood).toBe(140);
      expect(result.totalReject).toBe(10);
      expect(result.qualityRate).toBeCloseTo(140 / 150);
    });

    it('retorna qualityRate 0 quando não há registros', async () => {
      prismaMock.productionRecord.findMany.mockResolvedValue([]);

      const result = await service.getShiftSummary(SHIFT_ID);

      expect(result.qualityRate).toBe(0);
      expect(result.byMachine).toEqual([]);
    });
  });
});
