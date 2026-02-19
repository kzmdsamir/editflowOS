
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const owner = await prisma.user.findFirst({
        where: { role: 'owner' },
        include: { ownedStudio: true }
    });

    if (!owner || !owner.ownedStudio) {
        console.log('No owner or studio found to link members to.');
        return;
    }

    const studioId = owner.ownedStudio.id;
    console.log(`Linking all users to Studio: ${owner.ownedStudio.name} (ID: ${studioId})`);

    const updated = await prisma.user.updateMany({
        where: {
            role: { in: ['editor', 'client'] },
            studioId: null
        },
        data: { studioId }
    });

    console.log(`Updated ${updated.count} users.`);
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
