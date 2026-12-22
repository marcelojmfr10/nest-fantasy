import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  EmptyToNull,
  ToBoolean,
  ToInt,
  Trim,
} from '../../common/dto/form-transforms.js';

/** JSON o `multipart/form-data` con imagen opcional en el campo `image`. */
export class CreateGroupDto {
  @ApiProperty({ example: 'Amigos del barrio' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiProperty()
  @ToInt()
  @IsInt()
  @Min(1)
  tournamentId: number;

  @ApiPropertyOptional({
    nullable: true,
    example: 'Valor $10. Primer puesto 70%.',
  })
  @EmptyToNull()
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(2000)
  remarks?: string | null;
}

/** El torneo de un grupo no cambia (sus pronósticos dependen de él). */
export class UpdateGroupDto extends PartialType(
  OmitType(CreateGroupDto, ['tournamentId'] as const),
) {
  @ApiPropertyOptional()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}

/** Solo para la documentación OpenAPI: el archivo no pasa por el DTO. */
export class GroupForm extends CreateGroupDto {
  @ApiPropertyOptional({
    type: 'string',
    format: 'binary',
    description: 'jpeg, png o webp, máx. 2 MB',
  })
  image?: unknown;
}

export class JoinGroupDto {
  @ApiProperty({ example: 'K7Q2MZ' })
  @Trim()
  @IsString()
  @Length(6, 6)
  code: string;
}

export class AddMemberDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateMemberDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}
