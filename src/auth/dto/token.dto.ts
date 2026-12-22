import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { IsStrongPassword } from './password.js';

export class TokenDto {
  @ApiProperty({ description: 'Token recibido en el enlace del correo' })
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token: string;
}

export class ResetPasswordDto extends TokenDto {
  @IsStrongPassword()
  newPassword: string;
}
