import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma.service';

describe('Machines HTTP API', () => {
  let app: INestApplication;
  let token: string;
  const id = 'd047b750-d26a-4cac-975a-08eab437d8d0';
  const machine = {
    id,
    code: 'MAQ-001',
    name: 'Prensa',
    status: 'STOPPED',
    notes: null,
  };
  let permissions: { resource: string; action: string }[];
  const prisma = {
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
    user: { findUnique: jest.fn() },
    machine: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      delete: jest.fn(),
    },
    machineStatusHistory: { create: jest.fn() },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'machines-test-secret';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = module.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    token = new JwtService({ secret: process.env.JWT_SECRET }).sign({
      sub: 'user-id',
      type: 'access',
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    permissions = [
      { resource: 'machines', action: 'create' },
      { resource: 'machines', action: 'update' },
    ];
    prisma.user.findUnique.mockImplementation(async () => ({
      id: 'user-id',
      isActive: true,
      role: { name: 'OPERATOR', permissions },
    }));
    prisma.machine.findMany.mockResolvedValue([machine]);
    prisma.machine.findUnique.mockResolvedValue(machine);
    prisma.machine.findUniqueOrThrow.mockResolvedValue(machine);
    prisma.machine.create.mockImplementation(async ({ data }) => ({
      ...machine,
      ...data,
    }));
    prisma.machine.update.mockImplementation(async ({ data }) => ({
      ...machine,
      ...data,
    }));
    prisma.$queryRaw.mockResolvedValue([{ id }]);
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires a valid JWT', async () => {
    await request(app.getHttpServer()).get('/api/v1/machines').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/machines')
      .auth('invalid', { type: 'bearer' })
      .expect(401);
    expect(prisma.machine.findMany).not.toHaveBeenCalled();
  });

  it('does not register the removed route alias', async () => {
    await request(app.getHttpServer())
      .get('/api/machines')
      .auth(token, { type: 'bearer' })
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/machines')
      .auth(token, { type: 'bearer' })
      .send({ code: 'M1', name: 'Prensa' })
      .expect(404);
    expect(prisma.machine.findMany).not.toHaveBeenCalled();
    expect(prisma.machine.create).not.toHaveBeenCalled();
  });

  it('documents exactly six machine operations under the canonical prefix', () => {
    const document = SwaggerModule.createDocument(app, {
      info: { title: 'Test API', version: '1.0' },
    });
    const operations = Object.entries(document.paths).flatMap(([path, item]) =>
      Object.entries(item ?? {})
        .filter(([, operation]) => operation?.tags?.includes('Machines'))
        .map(([method]) => `${method.toUpperCase()} ${path}`),
    );
    expect(operations.sort()).toEqual([
      'DELETE /api/v1/machines/{id}',
      'GET /api/v1/machines',
      'GET /api/v1/machines/{id}',
      'PATCH /api/v1/machines/{id}',
      'PATCH /api/v1/machines/{id}/status',
      'POST /api/v1/machines',
    ].sort());
  });

  it('allows operators to change status through the dedicated route with history', async () => {
    permissions = [];
    const shiftId = '06f56a59-87f8-4ddc-a17f-c0b35a85c744';
    await request(app.getHttpServer())
      .patch(`/api/v1/machines/${id}/status`)
      .auth(token, { type: 'bearer' })
      .send({ status: 'RUNNING', shiftId })
      .expect(200);
    expect(prisma.machine.update).toHaveBeenCalledWith({
      where: { id },
      data: { status: 'RUNNING', currentShiftId: shiftId },
    });
    expect(prisma.machineStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        changedById: 'user-id',
        fromStatus: 'STOPPED',
        toStatus: 'RUNNING',
      }),
    });
  });

  it.each([
    {},
    { status: 'IDLE' },
    { status: null },
    { status: 'RUNNING', shiftId: 'invalid' },
    { status: 'RUNNING', shiftId: null },
  ])('validates the dedicated status body %j', async (body) => {
    await request(app.getHttpServer())
      .patch(`/api/v1/machines/${id}/status`)
      .auth(token, { type: 'bearer' })
      .send(body)
      .expect(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('denies status changes to viewers', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-id',
      isActive: true,
      role: { name: 'VIEWER', permissions: [] },
    });
    await request(app.getHttpServer())
      .patch(`/api/v1/machines/${id}/status`)
      .auth(token, { type: 'bearer' })
      .send({ status: 'RUNNING' })
      .expect(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('restricts deletion to administrators', async () => {
    await request(app.getHttpServer())
      .delete(`/api/v1/machines/${id}`)
      .auth(token, { type: 'bearer' })
      .expect(403);
    expect(prisma.machine.delete).not.toHaveBeenCalled();
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-id',
      isActive: true,
      role: { name: 'ADMIN', permissions: [] },
    });
    prisma.machine.delete.mockResolvedValue(machine);
    prisma.machine.findUniqueOrThrow.mockResolvedValue({
      _count: {
        statusHistory: 0,
        productionRecords: 0,
        stops: 0,
        occurrences: 0,
      },
    });
    await request(app.getHttpServer())
      .delete(`/api/v1/machines/${id}`)
      .auth(token, { type: 'bearer' })
      .expect(204);
  });

  it('lists machines for authenticated users without write permissions', async () => {
    permissions = [];
    const response = await request(app.getHttpServer())
      .get('/api/v1/machines')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(response.body).toEqual([machine]);
  });

  it('rejects writes without the appropriate permission', async () => {
    permissions = [];
    await request(app.getHttpServer())
      .post('/api/v1/machines')
      .auth(token, { type: 'bearer' })
      .send({ code: 'M1', name: 'Prensa' })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/machines/${id}`)
      .auth(token, { type: 'bearer' })
      .send({ status: 'RUNNING' })
      .expect(403);
    expect(prisma.machine.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates a machine with all spreadsheet fields', async () => {
    const body = {
      code: ' M1 ',
      name: ' Prensa ',
      description: 'Teste',
      sector: 'A',
      model: 'P',
      manufacturer: 'ACME',
      capacity: 100,
      status: 'MAINTENANCE',
      notes: 'Revisão',
    };
    const response = await request(app.getHttpServer())
      .post('/api/v1/machines')
      .auth(token, { type: 'bearer' })
      .send(body)
      .expect(201);
    expect(response.body).toMatchObject({
      ...body,
      code: 'M1',
      name: 'Prensa',
    });
  });

  it.each([
    {},
    { code: ' ', name: 'Prensa' },
    { code: 'M1', name: null },
    { code: 'M1', name: 'Prensa', capacity: -1 },
    { code: 'M1', name: 'Prensa', capacity: 1.5 },
    { code: 'M1', name: 'Prensa', capacity: 2147483648 },
    { code: 'M1', name: 'Prensa', status: 'IDLE' },
    { code: 'M1', name: 'Prensa', status: null },
    { code: 'M1', name: 'Prensa', status: 'INVALID' },
    { code: 'M1', name: 'Prensa', currentShiftId: 'untrusted' },
    { code: 123, name: 'Prensa' },
    { code: false, name: 'Prensa' },
    { code: 'M1', name: 123 },
    { code: 'M1', name: true },
    { code: 123, name: true },
    { code: 'M'.repeat(101), name: 'Prensa' },
    { code: 'M1', name: 'P'.repeat(256) },
  ])('rejects invalid creation input %j', async (body) => {
    await request(app.getHttpServer())
      .post('/api/v1/machines')
      .auth(token, { type: 'bearer' })
      .send(body)
      .expect(400);
    expect(prisma.machine.create).not.toHaveBeenCalled();
  });

  it.each(['RUNNING', 'STOPPED', 'MAINTENANCE', 'OFFLINE'])(
    'accepts the status %s',
    async (status) => {
      await request(app.getHttpServer())
        .post('/api/v1/machines')
        .auth(token, { type: 'bearer' })
        .send({ code: 'M1', name: 'Prensa', status })
        .expect(201);
    },
  );

  it.each([
    { code: null },
    { name: null },
    { status: null },
    { code: ' ' },
    { status: 'IDLE' },
    { code: 123 },
    { code: false },
    { name: 123 },
    { name: true },
    { code: 123, name: true },
    { code: 'M'.repeat(101) },
    { name: 'P'.repeat(256) },
  ])('rejects invalid partial edits %j', async (body) => {
    await request(app.getHttpServer())
      .patch(`/api/v1/machines/${id}`)
      .auth(token, { type: 'bearer' })
      .send(body)
      .expect(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('edits status and clears optional notes', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/machines/${id}`)
      .auth(token, { type: 'bearer' })
      .send({ status: 'RUNNING', notes: null })
      .expect(200);
    expect(response.body).toMatchObject({ status: 'RUNNING', notes: null });
    expect(prisma.machineStatusHistory.create).toHaveBeenCalledWith({
      data: {
        id: expect.any(String),
        machineId: id,
        fromStatus: 'STOPPED',
        toStatus: 'RUNNING',
        changedById: 'user-id',
      },
    });
  });

  it('returns 400 for an invalid UUID and 404 for a missing machine', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/machines/invalid')
      .auth(token, { type: 'bearer' })
      .expect(400);
    prisma.machine.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get(`/api/v1/machines/${id}`)
      .auth(token, { type: 'bearer' })
      .expect(404);
  });

  it('rejects inactive accounts', async () => {
    prisma.user.findUnique.mockResolvedValue({ isActive: false });
    await request(app.getHttpServer())
      .get('/api/v1/machines')
      .auth(token, { type: 'bearer' })
      .expect(401);
  });

  it('allows login to reach credential validation without an existing JWT', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'wrong-password' })
      .expect(401);
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'test@example.com' } }),
    );
  });
});
