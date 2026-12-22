import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { MailModule } from '../mail/mail.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { AdminPolicy } from './policies/admin.policy.js';
import { UserTokensService } from './user-tokens.service.js';

@Module({
  imports: [
    // Solo token de acceso (sin refresh): no hace falta almacén de sesiones.
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: config.getOrThrow<Duration>('JWT_EXPIRES_IN'),
        },
        refreshToken: false,
      }),
    }),
    MailModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuth, UserTokensService, AdminPolicy],
  exports: [AuthService, AdminPolicy],
})
export class AuthModule {}
