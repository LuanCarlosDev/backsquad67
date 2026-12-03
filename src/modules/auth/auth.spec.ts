import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma.service';

describe('User registration', () => {
  let app: INestApplication;
  let token: string;
  let jwt: JwtService;
  let permissions: { resource: string; action: string }[];
  let currentRoleName: string;
  const operatorRole = {
    id: 'ea7c6712-630e-4f00-b509-a665eb37bba4',
    name: 'OPERATOR',
    permissions: [],
  };
  const privilegedRoleId = 'b668ef43-20c7-4226-9856-a572147bc35e';
  const registration = {
    email: 'newuser@example.com',
    password: 'test-password',
    fullName: 'New User',
  };
  const prisma = {
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
    user: { findUnique: jest.fn(), create: jest.fn() },
    role: { findFirst: jest.fn() },
    machine: { create: jest.fn() },
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'registration-test-secret';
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
    jwt = new JwtService({ secret: process.env.JWT_SECRET });
    token = jwt.sign({ sub: 'existing-user', type: 'access' });
  });

  beforeEach(() => {
    jest.resetAllMocks();
    permissions = [];
    currentRoleName = operatorRole.name;
    prisma.user.findUnique.mockImplementation(async ({ where }) =>
      where.id
        ? {
            id: 'existing-user',
            email: 'existing@example.com',
            isActive: true,
            roleId: operatorRole.id,
            role: { ...operatorRole, name: currentRoleName, permissions },
          }
        : null,
    );
    prisma.role.findFirst.mockResolvedValue(operatorRole);
    prisma.user.create.mockImplementation(async ({ data }) => ({
      ...data,
      id: 'new-user',
      role: operatorRole,
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires authentication before registering users', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(registration)
      .expect(401);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('prevents a user without machine permissions from creating a privileged account', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/machines')
      .auth(token, { type: 'bearer' })
      .send({ code: 'M1', name: 'Prensa' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .auth(token, { type: 'bearer' })
      .send({ ...registration, roleId: privilegedRoleId })
      .expect(403);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.machine.create).not.toHaveBeenCalled();
  });

  it('requires users:create even when no role is requested', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .auth(token, { type: 'bearer' })
      .send(registration)
      .expect(403);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects a client-selected role even for a user allowed to register accounts', async () => {
    permissions = [{ resource: 'users', action: 'create' }];
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .auth(token, { type: 'bearer' })
      .send({ ...registration, roleId: privilegedRoleId })
      .expect(400);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('assigns the default operator role when registration is authorized', async () => {
    permissions = [{ resource: 'users', action: 'create' }];
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .auth(token, { type: 'bearer' })
      .send(registration)
      .expect(201);
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: registration.email,
          roleId: operatorRole.id,
        }),
      }),
    );
    expect(jwt.verify(response.body.accessToken)).toMatchObject({
      sub: 'new-user',
      roleId: operatorRole.id,
      permissions: [],
    });
    expect(response.body).not.toHaveProperty('passwordHash');
  });

  it('does not create an account when the default role is missing', async () => {
    permissions = [{ resource: 'users', action: 'create' }];
    prisma.role.findFirst.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .auth(token, { type: 'bearer' })
      .send(registration)
      .expect(503);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects numeric credentials instead of converting them to text', async () => {
    permissions = [{ resource: 'users', action: 'create' }];
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .auth(token, { type: 'bearer' })
      .send({ ...registration, password: 123456, fullName: 123 })
      .expect(400);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('allows ADMIN and MANAGER roles to register operators even without explicit users:create permission', async () => {
    for (const roleName of ['ADMIN', 'MANAGER']) {
      currentRoleName = roleName;
      await request(app.getHttpServer())
        .post('/api/auth/register')
        .auth(token, { type: 'bearer' })
        .send(registration)
        .expect(201);
    }
    expect(prisma.user.create).toHaveBeenCalledTimes(2);
  });
});
