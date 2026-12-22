import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

describe('Base de pruebas (e2e)', () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('usa la base fantasy_test', async () => {
    const [{ db }] = await prisma.$queryRaw<
      { db: string }[]
    >`SELECT current_database() AS db`;
    expect(db).toBe('fantasy_test');
  });

  it('tiene los países sembrados', async () => {
    expect(await prisma.country.count()).toBeGreaterThan(100);
  });

  it('rechaza un pronóstico duplicado del mismo usuario, grupo y partido', async () => {
    const country = await prisma.country.findFirstOrThrow();
    const user = await prisma.user.create({
      data: {
        email: 'dup@test.local',
        passwordHash: 'x',
        firstName: 'A',
        lastName: 'B',
        countryId: country.id,
      },
    });
    const [local, visitor] = await Promise.all(
      ['Local', 'Visitante'].map((name) =>
        prisma.team.create({ data: { name, countryId: country.id } }),
      ),
    );
    const tournament = await prisma.tournament.create({
      data: { name: 'Copa prueba' },
    });
    const match = await prisma.match.create({
      data: {
        tournamentId: tournament.id,
        date: new Date(),
        localId: local.id,
        visitorId: visitor.id,
      },
    });
    const group = await prisma.group.create({
      data: {
        name: 'G',
        code: 'ABC123',
        adminId: user.id,
        tournamentId: tournament.id,
      },
    });
    const data = {
      tournamentId: tournament.id,
      groupId: group.id,
      matchId: match.id,
      userId: user.id,
    };
    await prisma.prediction.create({ data });
    await expect(prisma.prediction.create({ data })).rejects.toMatchObject({
      code: 'P2002',
    });
  });
});
