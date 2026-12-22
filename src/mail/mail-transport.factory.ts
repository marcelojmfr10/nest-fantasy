import { ConfigService } from '@nestjs/config';
import {
  MailModuleOptions,
  ResendTransport,
  SmtpTransport,
} from '@nestjs/mail';

/**
 * Resend en producción (MAIL_PROVIDER=resend) y SMTP en desarrollo, normalmente Mailpit.
 * Las credenciales salen siempre de variables de entorno.
 */
export function mailOptionsFactory(config: ConfigService): MailModuleOptions {
  const from = config.getOrThrow<string>('MAIL_FROM');
  if (config.get('MAIL_PROVIDER') === 'resend') {
    return {
      from,
      transport: new ResendTransport({
        apiKey: config.getOrThrow<string>('RESEND_API_KEY'),
      }),
    };
  }

  const user = config.get<string>('SMTP_USER', '');
  return {
    from,
    transport: new SmtpTransport({
      host: config.getOrThrow<string>('SMTP_HOST'),
      port: config.getOrThrow<number>('SMTP_PORT'),
      startTls: config.get<'required' | 'opportunistic' | 'never'>(
        'SMTP_STARTTLS',
        'never',
      ),
      ...(user
        ? { auth: { user, pass: config.get<string>('SMTP_PASSWORD', '') } }
        : {}),
    }),
  };
}
