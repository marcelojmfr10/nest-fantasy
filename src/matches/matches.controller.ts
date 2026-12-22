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
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminPolicy } from '../auth/policies/admin.policy.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { CreateMatchDto, UpdateMatchDto } from './dto/match.dto.js';
import { MatchesService } from './matches.service.js';

@ApiTags('matches')
@ApiBearerAuth()
@Controller()
export class MatchesController {
  constructor(private readonly matches: MatchesService) {}

  @Get('tournaments/:tournamentId/matches')
  @Can.Anyone()
  findByTournament(
    @Param('tournamentId', ParseIntPipe) tournamentId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.matches.findByTournament(tournamentId, query);
  }

  @Post('tournaments/:tournamentId/matches')
  @Can(AdminPolicy, 'manage')
  create(
    @Param('tournamentId', ParseIntPipe) tournamentId: number,
    @Body() dto: CreateMatchDto,
  ) {
    return this.matches.create(tournamentId, dto);
  }

  @Get('matches/:id')
  @Can.Anyone()
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.matches.findOne(id);
  }

  @Patch('matches/:id')
  @Can(AdminPolicy, 'manage')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateMatchDto) {
    return this.matches.update(id, dto);
  }

  @Delete('matches/:id')
  @Can(AdminPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.matches.remove(id);
  }
}
