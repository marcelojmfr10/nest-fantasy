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
  AddTournamentTeamDto,
  CreateTournamentDto,
  UpdateTournamentDto,
  TournamentForm,
} from './dto/tournament.dto.js';
import { TournamentTeamsService } from './tournament-teams.service.js';
import { TournamentsService } from './tournaments.service.js';

@ApiTags('tournaments')
@ApiBearerAuth()
@Controller('tournaments')
export class TournamentsController {
  constructor(
    private readonly tournaments: TournamentsService,
    private readonly tournamentTeams: TournamentTeamsService,
  ) {}

  @Get()
  @Can.Anyone()
  findAll(@Query() query: PaginationQueryDto) {
    return this.tournaments.findAll(query);
  }

  @Get('options')
  @Can.Anyone()
  options() {
    return this.tournaments.options();
  }

  @Get(':id')
  @Can.Anyone()
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.tournaments.findOne(id);
  }

  @Post()
  @Can(AdminPolicy, 'manage')
  @AcceptsImage()
  @ApiBody({ type: TournamentForm })
  create(
    @Body() dto: CreateTournamentDto,
    @ImageFile() file?: Express.Multer.File,
  ) {
    return this.tournaments.create(dto, file);
  }

  @Patch(':id')
  @Can(AdminPolicy, 'manage')
  @AcceptsImage()
  @ApiBody({ type: TournamentForm })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTournamentDto,
    @ImageFile() file?: Express.Multer.File,
  ) {
    return this.tournaments.update(id, dto, file);
  }

  @Delete(':id')
  @Can(AdminPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.tournaments.remove(id);
  }

  @Get(':id/teams')
  @Can.Anyone()
  findTeams(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.tournamentTeams.findAll(id, query);
  }

  @Get(':id/teams/options')
  @Can.Anyone()
  teamOptions(@Param('id', ParseIntPipe) id: number) {
    return this.tournamentTeams.options(id);
  }

  @Post(':id/teams')
  @Can(AdminPolicy, 'manage')
  addTeam(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddTournamentTeamDto,
  ) {
    return this.tournamentTeams.add(id, dto.teamId);
  }

  @Delete(':id/teams/:teamId')
  @Can(AdminPolicy, 'manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeTeam(
    @Param('id', ParseIntPipe) id: number,
    @Param('teamId', ParseIntPipe) teamId: number,
  ): Promise<void> {
    return this.tournamentTeams.remove(id, teamId);
  }
}
