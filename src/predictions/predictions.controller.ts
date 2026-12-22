import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { UpdatePredictionDto } from './dto/prediction.dto.js';
import { PredictionsService } from './predictions.service.js';

@ApiTags('predictions')
@ApiBearerAuth()
@Controller()
export class PredictionsController {
  constructor(private readonly predictions: PredictionsService) {}

  @Get('groups/:groupId/predictions/me')
  @Can.Anyone()
  findMine(
    @CurrentUser('id') userId: string,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.predictions.findMine(userId, groupId, query);
  }

  @Get('groups/:groupId/predictions/me/balance')
  @Can.Anyone()
  findMyBalance(
    @CurrentUser('id') userId: string,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.predictions.findMyBalance(userId, groupId, query);
  }

  @Get('groups/:groupId/matches/:matchId/predictions')
  @Can.Anyone()
  findByMatch(
    @CurrentUser() user: AuthUser,
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('matchId', ParseIntPipe) matchId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.predictions.findByMatch(user, groupId, matchId, query);
  }

  @Get('groups/:groupId/positions')
  @Public()
  positions(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.predictions.positions(groupId, query);
  }

  /** Solo el dueño, hasta 10 minutos antes del partido y si está activo en el grupo. */
  @Patch('predictions/:id')
  @Can.Anyone()
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePredictionDto,
  ) {
    return this.predictions.update(userId, id, dto);
  }
}
