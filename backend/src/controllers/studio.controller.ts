import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';

export const getStudioMembers = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user!.id },
            select: { studioId: true }
        });

        if (!user?.studioId) {
            res.status(404).json({ error: 'Studio not found for this user' });
            return;
        }

        const members = await prisma.user.findMany({
            where: { studioId: user.studioId },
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
