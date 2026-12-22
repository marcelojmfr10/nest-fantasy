import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Authenticate, CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthUser } from './auth-user.js';
import { AuthService, LoginResult } from './auth.service.js';
import { EmailDto } from './dto/email.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResetPasswordDto, TokenDto } from './dto/token.dto.js';

@ApiTags('auth')
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Anónimo crea un USER. Con token de ADMIN puede crear otro ADMIN. */
  @Post('register')
  @Authenticate({ optional: true })
  @Can.Anyone()
  @ApiBearerAuth()
  register(
    @Body() dto: RegisterDto,
    @CurrentUser() caller: AuthUser | null,
  ): Promise<AuthUser> {
    return this.auth.register(dto, caller);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<LoginResult> {
    return this.auth.login(dto);
  }

  @Post('confirm-email')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  confirmEmail(@Body() dto: TokenDto): Promise<void> {
    return this.auth.confirmEmail(dto);
  }

  @Post('resend-confirmation')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  resendConfirmation(@Body() dto: EmailDto): Promise<void> {
    return this.auth.resendConfirmation(dto);
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  forgotPassword(@Body() dto: EmailDto): Promise<void> {
    return this.auth.forgotPassword(dto);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.auth.resetPassword(dto);
  }
}
