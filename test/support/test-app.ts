import { INestApplication } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { Role } from '../../src/generated/prisma/enums.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { setupApp } from '../../src/setup-app.js';
import { ImageStorage } from '../../src/storage/image-storage.js';
import { InMemoryImageStorage } from './in-memory-image.storage.js';

export const PASSWORD = 'Secreta#2026';

export interface TestApp {
  app: INestApplication<App>;
  prisma: PrismaService;
  mailbox: InMemoryMailTransport;
  images: InMemoryImageStorage;
  http: () => ReturnType<typeof request>;
  /** Crea un usuario confirmado directamente en la base y devuelve su id y token. */
  createUser: (options?: {
    role?: Role;
    confirmed?: boolean;
    email?: string;
  }) => Promise<{ id: string; email: string; token: string }>;
  close: () => Promise<void>;
}

let sequence = 0;

/**
 * App completa contra fantasy_test, con el correo e imágenes en memoria y un hash de contraseña
 * barato (el real tarda ~0,3 s por hash).
 */
export async function createTestApp(): Promise<TestApp> {
  const mailbox = new InMemoryMailTransport();
  const hasher = new PasswordHasher({ logN: 10 });
  const images = new InMemoryImageStorage();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailTransport)
    .useValue(mailbox)
    .overrideProvider(PasswordHasher)
    .useValue(hasher)
    .overrideProvider(ImageStorage)
    .useValue(images)
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  setupApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const tokens = app.get(TokenService);
  const country = await prisma.country.findFirstOrThrow({
    orderBy: { id: 'asc' },
  });

  return {
    app,
    prisma,
    mailbox,
    images,
    http: () => request(app.getHttpServer()),
    createUser: async ({ role = Role.USER, confirmed = true, email } = {}) => {
      sequence += 1;
      const user = await prisma.user.create({
        data: {
          email: email ?? `user${Date.now()}-${sequence}@test.local`,
          passwordHash: await hasher.hash(PASSWORD),
          firstName: `Nombre${sequence}`,
          lastName: `Apellido${sequence}`,
          countryId: country.id,
          role,
          emailConfirmedAt: confirmed ? new Date() : null,
        },
        select: { id: true, email: true },
      });
      const { accessToken } = await tokens.issue(user.id);
      return { ...user, token: accessToken };
    },
    close: () => app.close(),
  };
}

/** Token del enlace del último correo enviado a `email`. */
export function tokenFromMail(
  mailbox: InMemoryMailTransport,
  email: string,
): string {
  const token = mailbox
    .assertSent({ to: email })
    .link(/token=/)
    .searchParams.get('token');
  if (!token) {
    throw new Error(`El correo a ${email} no tiene token`);
  }
  return token;
}
