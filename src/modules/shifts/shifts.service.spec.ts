
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ShiftsService } from './shifts.service';

describe('ShiftsService', () => {
  const prismaMock = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };

  let service: ShiftsService;

  const turno = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'Manhã',
    start_time: new Date('2026-11-04T08:00:00'),
    end_time: new Date('2026-11-04T12:00:00'),
    created_at: new Date(),
    updated_at: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ShiftsService(prismaMock as any);
  });

  it('deve criar um turno', async () => {
    prismaMock.$queryRaw.mockResolvedValue([turno]);

    const resultado = await service.create({
      name: 'Manhã',
      startTime: '2026-11-04T08:00:00',
      endTime: '2026-11-04T12:00:00',
    });

    expect(resultado).toEqual(turno);
  });

  it('não deve criar turno sem nome', async () => {
    await expect(
      service.create({
        name: '   ',
        startTime: '2026-11-04T08:00:00',
        endTime: '2026-11-04T12:00:00',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('não deve aceitar horário final anterior ao inicial', async () => {
    await expect(
      service.create({
        name: 'Manhã',
        startTime: '2026-11-04T12:00:00',
        endTime: '2026-11-04T08:00:00',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve listar todos os turnos', async () => {
    prismaMock.$queryRaw.mockResolvedValue([turno]);

    const resultado = await service.findAll();

    expect(resultado).toEqual([turno]);
  });

  it('deve buscar um turno pelo ID', async () => {
    prismaMock.$queryRaw.mockResolvedValue([turno]);

    const resultado = await service.findOne(turno.id);

    expect(resultado).toEqual(turno);
  });

  it('deve retornar erro quando o turno não existir', async () => {
    prismaMock.$queryRaw.mockResolvedValue([]);

    await expect(
      service.findOne(turno.id),
    ).rejects.toThrow(NotFoundException);
  });

  it('deve atualizar um turno', async () => {
    const atualizado = {
      ...turno,
      name: 'Tarde',
    };

    prismaMock.$queryRaw
      .mockResolvedValueOnce([turno])
      .mockResolvedValueOnce([atualizado]);

    const resultado = await service.update(turno.id, {
      name: 'Tarde',
    });

    expect(resultado).toEqual(atualizado);
  });

  it('não deve atualizar sem informar nenhum campo', async () => {
    prismaMock.$queryRaw.mockResolvedValueOnce([turno]);

    await expect(
      service.update(turno.id, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve excluir um turno', async () => {
    prismaMock.$queryRaw.mockResolvedValue([turno]);
    prismaMock.$executeRaw.mockResolvedValue(1);

    const resultado = await service.remove(turno.id);

    expect(resultado.message).toBe('Turno excluído com sucesso.');
    expect(resultado.deleted).toEqual(turno);
  });
});
