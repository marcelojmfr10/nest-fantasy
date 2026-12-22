import 'dotenv/config';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaPg } from '@prisma/adapter-pg';
import { PASSWORD_PATTERN } from '../src/auth/dto/password.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

/**
 * Crea el primer administrador (o asciende uno existente). Solo un ADMIN puede crear
 * otros ADMIN desde la API, así que el primero sale de aquí.
 *
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run create-admin
 *
 * Opcionales: ADMIN_FIRST_NAME, ADMIN_LAST_NAME, ADMIN_COUNTRY (nombre del país).
 */
async function main(): Promise<void> {
  const email = process.env['ADMIN_EMAIL']?.trim().toLowerCase();
  const password = process.env['ADMIN_PASSWORD'];
  if (!email || !password) {
    throw new Error('Definir ADMIN_EMAIL y ADMIN_PASSWORD.');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL'] }),
  });
  try {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { role: 'ADMIN', emailConfirmedAt: new Date() },
      });
      console.log(`${email} ya existía: ahora es ADMIN (la contraseña no cambia).`);
      return;
    }

    if (!PASSWORD_PATTERN.test(password)) {
      throw new Error(
        'La contraseña necesita 8 caracteres o más, mayúscula, minúscula, dígito y símbolo.',
      );
    }
    const countryName = process.env['ADMIN_COUNTRY'];
    const country = await prisma.country.findFirst({
      where: countryName ? { name: { equals: countryName, mode: 'insensitive' } } : {},
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
    if (!country) {
      throw new Error('No hay países: ejecutar antes `npx prisma db seed`.');
    }

    await prisma.user.create({
      data: {
        email,
        passwordHash: await new PasswordHasher().hash(password),
        firstName: process.env['ADMIN_FIRST_NAME'] ?? 'Admin',
        lastName: process.env['ADMIN_LAST_NAME'] ?? 'Fantasy',
        countryId: country.id,
        role: 'ADMIN',
        emailConfirmedAt: new Date(),
      },
    });
    console.log(`Administrador ${email} creado (país: ${country.name}).`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();
