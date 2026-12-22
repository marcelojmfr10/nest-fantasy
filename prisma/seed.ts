import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { COUNTRIES } from './data/countries.js';

/**
 * Datos iniciales: solo países. No se siembran usuarios ni datos de prueba;
 * el primer administrador se crea con `npm run create-admin`.
 */
async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL'] }),
  });
  try {
    const { count } = await prisma.country.createMany({
      data: COUNTRIES.map((name) => ({ name })),
      skipDuplicates: true,
    });
    console.log(`Países creados: ${count}`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();
