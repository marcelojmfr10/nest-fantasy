import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminPolicy } from '../auth/policies/admin.policy.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { CountriesService } from './countries.service.js';
import { CountryDto } from './dto/country.dto.js';

@ApiTags('countries')
@ApiBearerAuth()
@Controller('countries')
export class CountriesController {
  constructor(private readonly countries: CountriesService) {}

  @Get()
  @Can.Anyone()
  findAll(@Query() query: PaginationQueryDto) {
    return this.countries.findAll(query);
  }

  @Get('options')
  @Public()
  options() {
    return this.countries.options();
  }

  @Get(':id')
  @Can.Anyone()
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.countries.findOne(id);
  }

  @Post()
  @Can(AdminPolicy, 'manage')
  create(@Body() dto: CountryDto) {
    return this.countries.create(dto);
  }

  @Patch(':id')
  @Can(AdminPolicy, 'manage')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: CountryDto) {
    return this.countries.update(id, dto);
  }

  @Delete(':id')
  @Can(AdminPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countries.remove(id);
  }
}
