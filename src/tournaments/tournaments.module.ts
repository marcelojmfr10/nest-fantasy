import { Module } from '@nestjs/common';
import { TournamentTeamsService } from './tournament-teams.service.js';
import { TournamentsController } from './tournaments.controller.js';
import { TournamentsService } from './tournaments.service.js';

@Module({
  controllers: [TournamentsController],
  providers: [TournamentsService, TournamentTeamsService],
})
export class TournamentsModule {}
