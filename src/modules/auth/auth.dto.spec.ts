import { plainToInstance } from 'class-transformer';
import { LoginDto, RegisterDto } from './auth.dto';

describe('auth DTOs', () => {
  it('normaliza o e-mail (trim + lowercase) no LoginDto', () => {
    const dto = plainToInstance(LoginDto, {
      email: '  Operador@Squad67.com  ',
      password: '123456',
    });

    expect(dto.email).toBe('operador@squad67.com');
  });

  it('normaliza o e-mail (trim + lowercase) no RegisterDto', () => {
    const dto = plainToInstance(RegisterDto, {
      email: '  Operador@Squad67.com  ',
      password: '123456',
      fullName: 'Operador',
    });

    expect(dto.email).toBe('operador@squad67.com');
  });
});
