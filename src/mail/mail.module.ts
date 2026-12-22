import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailModule as NestMailModule } from '@nestjs/mail';
import { AccountMailService } from './account-mail.service.js';
import { mailOptionsFactory } from './mail-transport.factory.js';

@Module({
  imports: [
    NestMailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: mailOptionsFactory,
    }),
  ],
  providers: [AccountMailService],
  exports: [AccountMailService],
})
export class MailModule {}
