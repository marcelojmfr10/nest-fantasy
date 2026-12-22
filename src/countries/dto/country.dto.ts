import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/dto/form-transforms.js';

export class CountryDto {
  @ApiProperty({ example: 'Guatemala' })
  @Trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;
}
