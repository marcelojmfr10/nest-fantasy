import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const present = (_: object, value: unknown) => value !== undefined;
const goal = (_: object, value: unknown) =>
  value !== undefined && value !== null;

export class CreateMatchDto {
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2028-06-14T19:00:00Z',
  })
  @Type(() => Date)
  @IsDate()
  date: Date;

  @ApiProperty()
  @IsInt()
  @Min(1)
  localId: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  visitorId: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/**
 * Con los dos marcadores el partido se cierra y se asignan los puntos. Con los dos en
 * null se reabre y se quitan los puntos. Uno solo no se admite.
 */
export class UpdateMatchDto {
  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @ValidateIf(present)
  @Type(() => Date)
  @IsDate()
  date?: Date;

  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsInt()
  @Min(1)
  localId?: number;

  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsInt()
  @Min(1)
  visitorId?: number;

  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: 99 })
  @ValidateIf(goal)
  @IsInt()
  @Min(0)
  @Max(99)
  goalsLocal?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: 99 })
  @ValidateIf(goal)
  @IsInt()
  @Min(0)
  @Max(99)
  goalsVisitor?: number | null;
}
