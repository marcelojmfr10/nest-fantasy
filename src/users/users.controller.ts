import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../auth/auth-user.js';
import { AuthService } from '../auth/auth.service.js';
import { ChangePasswordDto } from '../auth/dto/change-password.dto.js';
import { AdminPolicy } from '../auth/policies/admin.policy.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { Paginated } from '../common/pagination.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  @Can(AdminPolicy, 'manage')
  findAll(@Query() query: PaginationQueryDto): Promise<Paginated<AuthUser>> {
    return this.users.findAll(query);
  }

  @Get('me')
  @Can.Anyone()
  findMe(@CurrentUser('id') userId: string): Promise<AuthUser> {
    return this.users.findMe(userId);
  }

  @Patch('me')
  @Can.Anyone()
  updateMe(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ): Promise<AuthUser> {
    return this.users.updateMe(userId, dto);
  }

  @Post('me/password')
  @Can.Anyone()
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(
    @CurrentUser('id') userId: string,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    return this.auth.changePassword(userId, dto);
  }
}
