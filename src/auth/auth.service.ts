import { HttpStatus, Injectable } from '@nestjs/common';
import {
  AccessTokenResult,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { Role, UserTokenType } from '../generated/prisma/enums.js';
import { AccountMailService } from '../mail/account-mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthUser, authUserSelect } from './auth-user.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { EmailDto } from './dto/email.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResetPasswordDto, TokenDto } from './dto/token.dto.js';
import { afterFailedAttempt, isLockedOut } from './login-attempts.js';
import { UserTokensService } from './user-tokens.service.js';

export interface LoginResult extends AccessTokenResult {
  user: AuthUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly userTokens: UserTokensService,
    private readonly mail: AccountMailService,
  ) {}

  /**
   * Registro. El rol nunca lo decide el cliente: solo un ADMIN autenticado puede
   * crear otro ADMIN. El correo repetido lo rechaza el índice único (409 ERR003).
   */
  async register(dto: RegisterDto, caller: AuthUser | null): Promise<AuthUser> {
    const country = await this.prisma.country.findUnique({
      where: { id: dto.countryId },
      select: { id: true },
    });
    if (!country) {
      throw new AppException(ErrorCode.InvalidCountry);
    }

    const role =
      caller?.role === Role.ADMIN && dto.role === Role.ADMIN
        ? Role.ADMIN
        : Role.USER;
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash: await this.hasher.hash(dto.password),
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        countryId: dto.countryId,
        role,
      },
      select: authUserSelect,
    });

    const token = await this.userTokens.issue(
      user.id,
      UserTokenType.CONFIRM_EMAIL,
    );
    await this.mail.sendEmailConfirmation(user, token, dto.language);
    return user;
  }

  /**
   * Inicio de sesión. La contraseña se comprueba siempre (también sin usuario, contra un
   * hash ficticio) para que el tiempo de respuesta no revele qué correos existen.
   * 3 fallos seguidos bloquean la cuenta 5 minutos.
   */
  async login(dto: LoginDto): Promise<LoginResult> {
    const found = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: {
        ...authUserSelect,
        passwordHash: true,
        emailConfirmedAt: true,
        lockoutEnd: true,
      },
    });
    const valid = await this.hasher.verify(dto.password, found?.passwordHash);
    if (!found) {
      throw new AppException(
        ErrorCode.InvalidCredentials,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const now = new Date();
    if (isLockedOut(found.lockoutEnd, now)) {
      throw new AppException(ErrorCode.LockedOut, HttpStatus.UNAUTHORIZED);
    }

    if (!valid) {
      const { failedLoginCount } = await this.prisma.user.update({
        where: { id: found.id },
        data: { failedLoginCount: { increment: 1 } },
        select: { failedLoginCount: true },
      });
      const next = afterFailedAttempt(failedLoginCount, now);
      if (next.lockoutEnd) {
        await this.prisma.user.update({ where: { id: found.id }, data: next });
        throw new AppException(ErrorCode.LockedOut, HttpStatus.UNAUTHORIZED);
      }
      throw new AppException(
        ErrorCode.InvalidCredentials,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (!found.emailConfirmedAt) {
      throw new AppException(ErrorCode.EmailNotConfirmed, HttpStatus.FORBIDDEN);
    }

    const {
      passwordHash,
      emailConfirmedAt: _confirmed,
      lockoutEnd: _lockout,
      ...user
    } = found;
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: 0,
        lockoutEnd: null,
        ...(this.hasher.needsRehash(passwordHash)
          ? { passwordHash: await this.hasher.hash(dto.password) }
          : {}),
      },
    });

    const token = await this.tokens.issue(user.id, { method: 'password' });
    return { ...token, user };
  }

  async confirmEmail({ token }: TokenDto): Promise<void> {
    const userId = await this.userTokens.consume(
      token,
      UserTokenType.CONFIRM_EMAIL,
    );
    if (!userId) {
      throw new AppException(ErrorCode.InvalidToken);
    }
    await this.prisma.user.updateMany({
      where: { id: userId, emailConfirmedAt: null },
      data: { emailConfirmedAt: new Date() },
    });
  }

  /** Responde igual exista o no el correo, para no revelar qué cuentas hay. */
  async resendConfirmation({ email, language }: EmailDto): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        emailConfirmedAt: true,
      },
    });
    if (!user || user.emailConfirmedAt) {
      return;
    }
    const token = await this.userTokens.issue(
      user.id,
      UserTokenType.CONFIRM_EMAIL,
    );
    await this.mail.sendEmailConfirmation(user, token, language);
  }

  /** Responde igual exista o no el correo, para no revelar qué cuentas hay. */
  async forgotPassword({ email, language }: EmailDto): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, firstName: true, lastName: true },
    });
    if (!user) {
      return;
    }
    const token = await this.userTokens.issue(
      user.id,
      UserTokenType.RESET_PASSWORD,
    );
    await this.mail.sendPasswordReset(user, token, language);
  }

  /** Cambia la contraseña y desbloquea la cuenta. El enlace prueba que el correo es suyo. */
  async resetPassword({ token, newPassword }: ResetPasswordDto): Promise<void> {
    const userId = await this.userTokens.consume(
      token,
      UserTokenType.RESET_PASSWORD,
    );
    if (!userId) {
      throw new AppException(ErrorCode.InvalidToken);
    }
    const passwordHash = await this.hasher.hash(newPassword);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { emailConfirmedAt: true },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        failedLoginCount: 0,
        lockoutEnd: null,
        emailConfirmedAt: user.emailConfirmedAt ?? new Date(),
      },
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!(await this.hasher.verify(dto.currentPassword, passwordHash))) {
      throw new AppException(ErrorCode.InvalidCredentials);
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await this.hasher.hash(dto.newPassword) },
    });
  }
}
