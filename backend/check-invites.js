const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    try {
        const invites = await prisma.studioInvite.findMany({
            orderBy: { createdAt: 'desc' },
            take: 5
        });
        console.log('Recent Invites:', JSON.stringify(invites, null, 2));

        const members = await prisma.projectMember.findMany({
            include: { user: true, project: true },
            orderBy: { id: 'desc' }, // ProjectMember has random ID
            take: 5
        });
        console.log('Recent Project Members:', JSON.stringify(members, null, 2));

    } catch (err) {
        console.error(err);
    } finally {
        await prisma.$disconnect();
    }
}

check();
