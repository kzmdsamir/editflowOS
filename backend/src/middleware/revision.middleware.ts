import { Request, Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';
import prisma from '../lib/prisma';

/**
 * Middleware to enforce revision limits on a project.
 * Increments revisionUsed and blocks if limit is exceeded.
 */
export const checkRevisionLimit = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { projectId } = req.params;

        const project = await prisma.project.findUnique({
            where: { id: projectId },
            select: { revisionLimit: true, revisionUsed: true, ownerId: true },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found' });
            return;
        }

        if (project.revisionUsed >= project.revisionLimit) {
            res.status(403).json({
                error: 'Revision limit reached',
                revisionLimit: project.revisionLimit,
                revisionUsed: project.revisionUsed,
                message: `This project has used all ${project.revisionLimit} allowed revisions. Please upgrade your plan or contact the project owner.`,
            });
            return;
        }

        next();
    } catch (err) {
        next(err);
    }
};

/**
 * Middleware to enforce subscription plan storage limits.
 */
export const checkStorageLimit = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }

        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: { storageLimit: true },
        });

        if (!user) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        // Get total storage used by this user's projects
        const usedStorage = await prisma.file.aggregate({
            where: {
                project: { ownerId: req.user.id },
            },
            _sum: { size: true },
        });

        const usedBytes = usedStorage._sum.size || BigInt(0);
        const limitBytes = user.storageLimit;

        if (usedBytes >= limitBytes) {
            res.status(403).json({
                error: 'Storage limit exceeded',
                usedBytes: usedBytes.toString(),
                limitBytes: limitBytes.toString(),
                message: 'You have reached your storage limit. Please upgrade your subscription plan.',
            });
            return;
        }

        next();
    } catch (err) {
        next(err);
    }
};
