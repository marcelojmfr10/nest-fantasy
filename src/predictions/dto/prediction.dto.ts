import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';

const notNull = (_: object, value: unknown) => value !== null;

/** Los dos marcadores con número, o los dos en null para borrar el pronóstico. */
export class UpdatePredictionDto {
  @ApiProperty({ nullable: true, minimum: 0, maximum: 99 })
  @ValidateIf(notNull)
  @IsInt()
  @Min(0)
  @Max(99)
  goalsLocal: number | null;

  @ApiProperty({ nullable: true, minimum: 0, maximum: 99 })
  @ValidateIf(notNull)
  @IsInt()
  @Min(0)
  @Max(99)
  goalsVisitor: number | null;
}
