// Test script for acceptInvite flow
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fetchJSON(url, options) {
    const res = await fetch(url, {
        headers: { 'Content-Type': 'application/json', ...options?.headers },
        ...options
    });
    const data = await res.json();
    if (!res.ok) throw new Error(JSON.stringify(data));
    return data;
}

async function run() {
    try {
        const owner = await prisma.user.findFirst({ where: { role: 'owner' } });
        let project = await prisma.project.findFirst({ where: { ownerId: owner.id } });

        console.log('Project ID:', project.id);

        const testEmail = `test.existing.${Date.now()}@example.com`;
        const role = 'client';
        const token = crypto.randomBytes(32).toString('hex');

        // 1. Register a user IN ADVANCE
        const registerData = await fetchJSON('http://localhost:5000/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ name: 'Test Existing', email: testEmail, password: 'password123', role: role })
        });
        const clientToken = registerData.token;
        console.log('User Pre-Registered!', registerData.user.id);

        // 2. Create Invite in DB pointing to the project
        const invite = await prisma.studioInvite.create({
            data: {
                email: testEmail,
                role: role,
                studioId: owner.studioId,
                projectId: project.id,
                token: token,
                status: 'pending'
            }
        });
        console.log('Invite Created in DB:', invite.id);

        // 3. The existing user "clicks" the link and calls accept-invite
        console.log('Accepting invite...');
        const acceptData = await fetchJSON(`http://localhost:5000/api/studio/accept-invite/${token}`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${clientToken}` }
        });
        console.log('Accept result:', acceptData);

        // 4. Fetch projects for the client
        const projectsData = await fetchJSON('http://localhost:5000/api/projects', {
            headers: { Authorization: `Bearer ${clientToken}` }
        });

        console.log('Projects array length after accepting:', projectsData.projects.length);
        if (projectsData.projects.length > 0) {
            console.log('SUCCESS: Project is visible to existing client');
        } else {
            console.log('FAILED: Project array is empty!');
            const dbMembers = await prisma.projectMember.findMany({ where: { userId: registerData.user.id } });
            console.log('ProjectMembers in DB:', dbMembers);
        }

    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await prisma.$disconnect();
    }
}

run();
