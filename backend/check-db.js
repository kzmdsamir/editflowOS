const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    try {
        const users = await prisma.user.findMany({
            select: { id: true, email: true, role: true, studioId: true }
        });
        console.log('Users:', JSON.stringify(users, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value, 2));

        const projects = await prisma.project.findMany({
            include: { members: true }
        });
        console.log('Projects:', JSON.stringify(projects, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value, 2));

        const members = await prisma.projectMember.findMany();
        console.log('Project Members:', JSON.stringify(members, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value, 2));
    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

check();
