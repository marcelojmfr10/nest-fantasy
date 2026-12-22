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
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AcceptsImage, ImageFile } from '../common/upload/image-file.js';
import {
  AddMemberDto,
  CreateGroupDto,
  GroupForm,
  JoinGroupDto,
  UpdateGroupDto,
  UpdateMemberDto,
} from './dto/group.dto.js';
import { GroupsService } from './groups.service.js';
import { MembersService } from './members.service.js';

/**
 * Las rutas de escritura admiten a cualquier usuario autenticado (`@Can.Anyone()`):
 * el service comprueba con `GroupPolicy` que sea el administrador del grupo o un ADMIN.
 */
@ApiTags('groups')
@ApiBearerAuth()
@Controller('groups')
export class GroupsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly members: MembersService,
  ) {}

  @Get()
  @Can.Anyone()
  findMine(
    @CurrentUser('id') userId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.groups.findMine(userId, query);
  }

  @Get('public')
  @Public()
  findPublic(@Query() query: PaginationQueryDto) {
    return this.groups.findPublic(query);
  }

  @Get('by-code/:code')
  @Can.Anyone()
  findByCode(@Param('code') code: string) {
    return this.groups.findByCode(code);
  }

  @Post('join')
  @Can.Anyone()
  join(@CurrentUser() user: AuthUser, @Body() dto: JoinGroupDto) {
    return this.members.join(user, dto.code);
  }

  @Get(':id')
  @Public()
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.groups.findOne(id);
  }

  @Post()
  @Can.Anyone()
  @AcceptsImage()
  @ApiBody({ type: GroupForm })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateGroupDto,
    @ImageFile() file?: Express.Multer.File,
  ) {
    return this.groups.create(user, dto, file);
  }

  @Patch(':id')
  @Can.Anyone()
  @AcceptsImage()
  @ApiBody({ type: GroupForm })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGroupDto,
    @ImageFile() file?: Express.Multer.File,
  ) {
    return this.groups.update(user, id, dto, file);
  }

  @Delete(':id')
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.groups.remove(user, id);
  }

  @Get(':id/members')
  @Can.Anyone()
  findMembers(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.members.findAll(id, query);
  }

  @Get(':id/members/me')
  @Can.Anyone()
  findMyMembership(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('id') userId: string,
  ) {
    return this.members.findMine(id, userId);
  }

  @Post(':id/members')
  @Can.Anyone()
  addMember(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddMemberDto,
  ) {
    return this.members.add(user, id, dto);
  }

  @Patch(':id/members/:memberId')
  @Can.Anyone()
  updateMember(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.members.update(user, id, memberId, dto.isActive);
  }
}
