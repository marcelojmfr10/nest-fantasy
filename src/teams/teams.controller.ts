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
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { AdminPolicy } from '../auth/policies/admin.policy.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AcceptsImage, ImageFile } from '../common/upload/image-file.js';
import {
  CreateTeamDto,
  TeamForm,
  TeamOptionsQueryDto,
  UpdateTeamDto,
} from './dto/team.dto.js';
import { TeamsService } from './teams.service.js';

@ApiTags('teams')
@ApiBearerAuth()
@Controller('teams')
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  @Can.Anyone()
  findAll(@Query() query: PaginationQueryDto) {
    return this.teams.findAll(query);
  }

  @Get('options')
  @Can.Anyone()
  options(@Query() query: TeamOptionsQueryDto) {
    return this.teams.options(query.countryId);
  }

  @Get(':id')
  @Can.Anyone()
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.teams.findOne(id);
  }

  @Post()
  @Can(AdminPolicy, 'manage')
  @AcceptsImage()
  @ApiBody({ type: TeamForm })
  create(@Body() dto: CreateTeamDto, @ImageFile() file?: Express.Multer.File) {
    return this.teams.create(dto, file);
  }

  @Patch(':id')
  @Can(AdminPolicy, 'manage')
  @AcceptsImage()
  @ApiBody({ type: TeamForm })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTeamDto,
    @ImageFile() file?: Express.Multer.File,
  ) {
    return this.teams.update(id, dto, file);
  }

  @Delete(':id')
  @Can(AdminPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.teams.remove(id);
  }
}
