import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthorizationModule } from '@nestjs/authorization';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { envValidationSchema } from './config/env.validation.js';
import { CountriesModule } from './countries/countries.module.js';
import { GroupsModule } from './groups/groups.module.js';
import { HealthModule } from './health/health.module.js';
import { MatchesModule } from './matches/matches.module.js';
import { PredictionsModule } from './predictions/predictions.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { StorageModule } from './storage/storage.module.js';
import { TeamsModule } from './teams/teams.module.js';
import { TournamentsModule } from './tournaments/tournaments.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: 60_000,
          limit: config.getOrThrow<number>('AUTH_THROTTLE_LIMIT'),
        },
      ],
    }),
    PrismaModule,
    // AuthModule (autenticación) debe ir antes que AuthorizationModule: su guard pone el usuario.
    AuthModule,
    // Niega por defecto: toda ruta declara @Public(), @Can.Anyone() o @Can(Policy, ...).
    AuthorizationModule.forRoot(),
    StorageModule,
    RealtimeModule,
    UsersModule,
    CountriesModule,
    TeamsModule,
    TournamentsModule,
    MatchesModule,
    GroupsModule,
    PredictionsModule,
    HealthModule,
  ],
})
export class AppModule {}
