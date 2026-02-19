
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const users = await prisma.user.findMany({
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            studioId: true
        }
    });
    console.log(JSON.stringify(users, null, 2));

    const studios = await prisma.studio.findMany();
    console.log('--- Studios ---');
    console.log(JSON.stringify(studios, null, 2));
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
