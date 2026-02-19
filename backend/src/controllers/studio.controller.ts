import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';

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
        const { email, role } = req.body;
        const studioId = req.user!.studioId;

        if (!studioId) {
            res.status(403).json({ error: 'Only members of a studio can invite others' });
            return;
        }

        if (!email || !role) {
            res.status(400).json({ error: 'Email and role are required' });
            return;
        }

        // Check if user already in studio
        const existingUser = await prisma.user.findFirst({
            where: { email, studioId }
        });

        if (existingUser) {
            res.status(400).json({ error: 'User is already a member of this studio' });
            return;
        }

        const invite = await prisma.studioInvite.create({
            data: {
                email,
                role,
                studioId,
                token: Math.random().toString(36).substring(2, 15), // Simple token for now
                status: 'pending'
            }
        });

        res.status(201).json({ message: 'Invitation sent', invite });
    } catch (err) {
        next(err);
    }
};

export const getStudioProjects = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user!.id },
            select: { studioId: true }
        });

        if (!user?.studioId) {
            res.status(404).json({ error: 'Studio not found' });
            return;
        }

        const projects = await prisma.project.findMany({
            where: { studioId: user.studioId },
            include: {
                owner: { select: { id: true, name: true } },
                _count: { select: { files: true, comments: true } }
            }
        });

        res.json({ projects });
    } catch (err) {
        next(err);
    }
};
