import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength } from 'class-validator';

/** Mínimo 8 caracteres con mayúscula, minúscula, dígito y símbolo (igual que Identity en .NET). */
export const PASSWORD_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

export function IsStrongPassword(): PropertyDecorator {
  return applyDecorators(
    ApiProperty({ minLength: 8, example: 'Secreta#2026' }),
    IsString(),
    MaxLength(128),
    Matches(PASSWORD_PATTERN, {
      message:
        'password must have at least 8 characters, an uppercase letter, a lowercase letter, a digit and a symbol',
    }),
  );
}
