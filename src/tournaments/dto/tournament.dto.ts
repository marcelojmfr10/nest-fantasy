import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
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
export class CreateTournamentDto {
  @ApiProperty({ example: 'Copa América - 2028' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @EmptyToNull()
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(2000)
  remarks?: string | null;
}

/** Solo para la documentación OpenAPI: el archivo no pasa por el DTO. */
export class TournamentForm extends CreateTournamentDto {
  @ApiPropertyOptional({
    type: 'string',
    format: 'binary',
    description: 'jpeg, png o webp, máx. 2 MB',
  })
  image?: unknown;
}

export class UpdateTournamentDto extends PartialType(CreateTournamentDto) {}

export class AddTournamentTeamDto {
  @ApiProperty()
  @ToInt()
  @IsInt()
  @Min(1)
  teamId: number;
}
