import { Global, Module } from '@nestjs/common';
import { RealtimeNotifier } from './realtime-notifier.service.js';
import { RealtimeGateway } from './realtime.gateway.js';

@Global()
@Module({
  providers: [RealtimeGateway, RealtimeNotifier],
  exports: [RealtimeNotifier],
})
export class RealtimeModule {}
