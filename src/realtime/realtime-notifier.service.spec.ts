import { Logger } from '@nestjs/common';
import { RealtimeNotifier } from './realtime-notifier.service.js';
import { RealtimeGateway } from './realtime.gateway.js';

describe('RealtimeNotifier', () => {
  it('un fallo al emitir se registra y no corta la petición', () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const gateway = {
      server: {
        to: () => {
          throw new Error('socket caído');
        },
      },
    } as unknown as RealtimeGateway;
    const notifier = new RealtimeNotifier(gateway);

    expect(() => notifier.membersChanged(1)).not.toThrow();
    expect(() => notifier.matchChanged(1, 2)).not.toThrow();
    expect(() => notifier.groupsChanged('u')).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
