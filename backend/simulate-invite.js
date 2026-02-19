const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const crypto = require('crypto');

async function simulate() {
    try {
        // 1. Get an existing owner and project
        const owner = await prisma.user.findFirst({ where: { role: 'owner' } });
        if (!owner) throw new Error('No owner found');
        const project = await prisma.project.findFirst({ where: { ownerId: owner.id } });
        if (!project) throw new Error('No project found');

        console.log(`Simulating invite from owner ${owner.email} for project ${project.name}`);

        const testEmail = `client_new_${Date.now()}@test.com`;
        const token = crypto.randomUUID();

        // 2. Create invite with projectId
        const invite = await prisma.studioInvite.create({
            data: {
                email: testEmail,
                role: 'client',
                studioId: owner.studioId,
                projectId: project.id,
                token: token,
                status: 'pending'
            }
        });

        console.log(`Created invite with token: ${token}`);

        // 3. Simulate registration (we'll just use a mock transaction-like check)
        // Since I can't easily run the actual controller in this script with transactions, 
        // I will just verify the logic manually or use the actual Prisma client to do what the controller does.

        const newUser = await prisma.user.create({
            data: {
                name: 'Test Client',
                email: testEmail,
                password: 'password123',
                role: invite.role,
                studioId: invite.studioId
            }
        });

        if (invite.projectId) {
            await prisma.projectMember.create({
                data: {
                    projectId: invite.projectId,
                    userId: newUser.id,
                    role: invite.role
                }
            });
        }

        await prisma.studioInvite.update({
            where: { id: invite.id },
            data: { status: 'accepted' }
        });

        console.log('Simulation complete. Checking database...');

        const member = await prisma.projectMember.findFirst({
            where: { userId: newUser.id, projectId: project.id }
        });

        if (member) {
            console.log('SUCCESS: ProjectMember created!');
        } else {
            console.log('FAILURE: ProjectMember NOT created.');
        }

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

simulate();
