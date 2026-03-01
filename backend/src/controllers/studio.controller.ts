import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { sendInviteEmail } from '../utils/sendEmail';
import crypto from 'crypto';

export const getStudioMembers = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const studioId = req.user!.studioId;

        if (!studioId) {
            res.status(404).json({ error: 'Studio not found for this user' });
            return;
        }

        const members = await prisma.user.findMany({
            where: { studioId },
            select: {
                id: true,
                name: true,
                email: true,
                role: true
            }
        });

        res.json({ members });
    } catch (err) {
        next(err);
    }
};

export const inviteMember = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { email, role, projectId } = req.body;
        const studioId = req.user!.studioId;
        console.log(`Creating invite: email=${email}, role=${role}, projectId=${projectId}, studioId=${studioId}`);

        if (!studioId) {
            res.status(403).json({ error: 'Only members of a studio can invite others' });
            return;
        }

        if (!email || !role) {
            res.status(400).json({ error: 'Email and role are required' });
            return;
        }

        // Check if user already in studio
        const existingMember = await prisma.user.findFirst({
            where: { email, studioId }
        });

        if (existingMember) {
            // If projectId provided, assign them directly
            if (projectId) {
                await prisma.projectMember.upsert({
                    where: { projectId_userId: { projectId, userId: existingMember.id } },
                    update: { role: role },
                    create: { projectId, userId: existingMember.id, role: role }
                });
                res.json({ message: 'User already in studio, assigned to project' });
                return;
            }
            res.status(400).json({ error: 'User is already a member of this studio' });
            return;
        }

        const invite = await prisma.studioInvite.create({
            data: {
                email,
                role,
                studioId,
                projectId,
                token: crypto.randomUUID(),
                status: 'pending'
            }
        });

        // Send Email
        try {
            await sendInviteEmail(email, invite.token);
        } catch (emailErr) {
            console.error('[ERROR] Failed to send invite email:', emailErr);
            // We don't fail the request if email fails, but we should log it
        }

        // Create In-App Notification if user exists
        const existingUser = await prisma.user.findUnique({
            where: { email }
        });

        if (existingUser) {
            await prisma.notification.create({
                data: {
                    userId: existingUser.id,
                    type: 'invite',
                    message: `You have been invited to join a studio as an ${role}.`
                }
            });
        }

        res.status(201).json({ message: 'Invitation sent', invite });
    } catch (err) {
        next(err);
    }
};

export const acceptInvite = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { token } = req.params;
        const userId = req.user?.id;

        if (!token) {
            res.status(400).json({ error: 'Token is required' });
            return;
        }

        const invite = await prisma.studioInvite.findUnique({
            where: { token }
        });

        if (!invite || invite.status !== 'pending') {
            res.status(404).json({ error: 'Invalid or expired invitation' });
            return;
        }

        // If user is logged in, we can update them directly
        if (userId) {
            const user = await prisma.user.findUnique({ where: { id: userId } });
            if (user && user.email === invite.email) {
                await prisma.user.update({
                    where: { id: userId },
                    data: {
                        studioId: invite.studioId,
                        role: invite.role
                    }
                });

                if (invite.projectId) {
                    console.log(`Auto-assigning user ${userId} to project ${invite.projectId} with role ${invite.role}`);
                    await prisma.projectMember.upsert({
                        where: { projectId_userId: { projectId: invite.projectId, userId } },
                        update: { role: invite.role },
                        create: { projectId: invite.projectId, userId, role: invite.role }
                    });
                }

                await prisma.studioInvite.update({
                    where: { id: invite.id },
                    data: { status: 'accepted' }
                });

                res.json({ message: 'Invitation accepted successfully' });
                return;
            } else if (user && user.email !== invite.email) {
                console.log(`Email mismatch in acceptInvite: user.email="${user.email}" vs invite.email="${invite.email}"`);
                res.status(400).json({ error: 'This invitation was sent to a different email address' });
                return;
            }
        }

        // If not logged in or email doesn't match, frontend should handle redirect to register/login with token
        res.json({ invite, message: 'Please log in or register with the same email to accept' });
    } catch (err) {
        next(err);
    }
};

export const getStudioProjects = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const studioId = req.user!.studioId;
        const userId = req.user!.id;
        const role = req.user!.role;

        if (!studioId) {
            res.status(404).json({ error: 'Studio not found' });
            return;
        }

        const projects = await prisma.project.findMany({
            where: {
                studioId,
                ...(role !== 'owner' && {
                    members: { some: { userId } }
                })
            },
            include: {
                owner: { select: { id: true, name: true } },
                members: { include: { user: { select: { id: true, name: true, role: true } } } },
                _count: { select: { files: true, comments: true } }
            }
        });

        res.json({ projects });
    } catch (err) {
        next(err);
    }
};

export const assignMemberToProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId, userId, role } = req.body;
        const ownerId = req.user!.id;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId }
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        // Verify user is in the same studio
        const member = await prisma.user.findFirst({
            where: { id: userId, studioId: req.user!.studioId }
        });

        if (!member) {
            res.status(400).json({ error: 'User is not a member of your studio' });
            return;
        }

        const assignment = await prisma.projectMember.upsert({
            where: {
                projectId_userId: { projectId, userId }
            },
            update: { role: role || member.role },
            create: {
                projectId,
                userId,
                role: role || member.role
            }
        });

        res.json({ message: 'Member assigned to project', assignment });
    } catch (err) {
        next(err);
    }
};
