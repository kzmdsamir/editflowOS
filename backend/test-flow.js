// Test script mapping the exact path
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

        const testEmail = `test.client.${Date.now()}@example.com`;
        const role = 'client';
        const token = crypto.randomBytes(32).toString('hex');

        // 2. Create Invite Directly in DB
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

        // 3. Register the new user
        const registerData = await fetchJSON('http://localhost:5000/api/auth/register', {
            method: 'POST',
            body: JSON.stringify({ name: 'Test Client', email: testEmail, password: 'password123', role: role })
        });

        const clientToken = registerData.token;
        console.log('User Registered!', registerData.user.id);

        // 4. Fetch projects for the new client
        const projectsData = await fetchJSON('http://localhost:5000/api/projects', {
            headers: { Authorization: `Bearer ${clientToken}` }
        });

        console.log('Projects array length for client:', projectsData.projects.length);
        if (projectsData.projects.length > 0) {
            console.log('SUCCESS: Project is visible to client');
            console.log(projectsData.projects[0].name);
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
