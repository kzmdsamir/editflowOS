
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const users = await prisma.user.findMany({
        where: { role: 'owner' },
        include: { studio: true, ownedStudio: true }
    });

    console.log('--- Checking Owners ---');
    for (const user of users) {
        console.log(`User: ${user.email} (ID: ${user.id})`);
        console.log(`  studioId: ${user.studioId}`);
        console.log(`  ownedStudio: ${user.ownedStudio ? user.ownedStudio.id : 'None'}`);

        if (!user.studioId || !user.ownedStudio) {
            console.log(`  [WARNING] Missing Studio! Attempting fix...`);

            // Check if studio exists but not linked?
            let studio = await prisma.studio.findUnique({ where: { ownerId: user.id } });

            if (!studio) {
                console.log(`  Creating new studio for ${user.name}...`);
                studio = await prisma.studio.create({
                    data: {
                        name: `${user.name}'s Studio`,
                        ownerId: user.id
                    }
                });
            }

            if (user.studioId !== studio.id) {
                console.log(`  Linking user to studio ${studio.id}...`);
                await prisma.user.update({
                    where: { id: user.id },
                    data: { studioId: studio.id }
                });
            }
            console.log(`  [FIXED] User ${user.email} is now linked to studio ${studio.id}`);
        } else {
            console.log(`  [OK] User is correctly linked.`);
        }
    }
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
