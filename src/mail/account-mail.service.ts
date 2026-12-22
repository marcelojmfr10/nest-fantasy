import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { html, Mailer } from '@nestjs/mail';
import type { Language } from '../auth/dto/language.js';

interface Recipient {
  email: string;
  firstName: string;
  lastName: string;
}

const TEXTS = {
  es: {
    confirmSubject: 'Fantasy - Confirmación de cuenta',
    confirmTitle: 'Confirmación de cuenta',
    confirmBody: 'Para habilitar tu usuario, haz clic en el botón:',
    confirmButton: 'Confirmar correo',
    resetSubject: 'Fantasy - Recuperación de contraseña',
    resetTitle: 'Recuperación de contraseña',
    resetBody:
      'Para cambiar tu contraseña, haz clic en el botón. El enlace vence en 1 hora:',
    resetButton: 'Cambiar contraseña',
    ignore: 'Si no fuiste tú, ignora este correo.',
  },
  en: {
    confirmSubject: 'Fantasy - Account confirmation',
    confirmTitle: 'Account confirmation',
    confirmBody: 'To enable your user, please click the button:',
    confirmButton: 'Confirm email',
    resetSubject: 'Fantasy - Password recovery',
    resetTitle: 'Password recovery',
    resetBody:
      'To change your password, click the button. The link expires in 1 hour:',
    resetButton: 'Change password',
    ignore: "If this wasn't you, ignore this email.",
  },
} as const;

/**
 * Correos de la cuenta. Un fallo de envío se registra y no rompe la petición: el
 * usuario puede pedir otro correo.
 */
@Injectable()
export class AccountMailService {
  private readonly logger = new Logger(AccountMailService.name);
  private readonly frontendUrl: string;

  constructor(
    private readonly mailer: Mailer,
    config: ConfigService,
  ) {
    this.frontendUrl = config
      .getOrThrow<string>('FRONTEND_URL')
      .replace(/\/$/, '');
  }

  sendEmailConfirmation(
    to: Recipient,
    token: string,
    language: Language = 'es',
  ): Promise<void> {
    const t = TEXTS[language];
    return this.send(
      to,
      t.confirmSubject,
      t.confirmTitle,
      t.confirmBody,
      t.confirmButton,
      t.ignore,
      this.link('/confirm-email', token),
    );
  }

  sendPasswordReset(
    to: Recipient,
    token: string,
    language: Language = 'es',
  ): Promise<void> {
    const t = TEXTS[language];
    return this.send(
      to,
      t.resetSubject,
      t.resetTitle,
      t.resetBody,
      t.resetButton,
      t.ignore,
      this.link('/reset-password', token),
    );
  }

  private link(path: string, token: string): string {
    const url = new URL(this.frontendUrl + path);
    url.searchParams.set('token', token);
    return url.toString();
  }

  private async send(
    to: Recipient,
    subject: string,
    title: string,
    body: string,
    button: string,
    ignore: string,
    link: string,
  ): Promise<void> {
    try {
      await this.mailer.send({
        to: { name: `${to.firstName} ${to.lastName}`, address: to.email },
        subject,
        html: html`<h1>Fantasy - ${title}</h1>
          <p>${body}</p>
          <p>
            <a href="${link}"><b>${button}</b></a>
          </p>
          <p>${ignore}</p>`,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar "${subject}"`,
        error instanceof Error ? error.stack : error,
      );
    }
  }
}
