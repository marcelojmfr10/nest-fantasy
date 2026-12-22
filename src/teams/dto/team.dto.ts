import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ToBoolean, ToInt, Trim } from '../../common/dto/form-transforms.js';

/** JSON o `multipart/form-data` con imagen opcional en el campo `image`. */
export class CreateTeamDto {
  @ApiProperty({ example: 'Guatemala' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiProperty()
  @ToInt()
  @IsInt()
  @Min(1)
  countryId: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isImageSquare?: boolean;
}

/** Solo para la documentación OpenAPI: el archivo no pasa por el DTO. */
export class TeamForm extends CreateTeamDto {
  @ApiPropertyOptional({
    type: 'string',
    format: 'binary',
    description: 'jpeg, png o webp, máx. 2 MB',
  })
  image?: unknown;
}

export class UpdateTeamDto extends PartialType(CreateTeamDto) {}

export class TeamOptionsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ToInt()
  @IsInt()
  @Min(1)
  countryId?: number;
}
