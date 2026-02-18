import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';

export const addComment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { timestamp, commentText } = req.body;
        const userId = req.user!.id;

        if (!commentText) {
            res.status(400).json({ error: 'Comment text is required' });
            return;
        }

        // Verify project access
        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                OR: [{ ownerId: userId }, { clientId: userId }],
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const comment = await prisma.comment.create({
            data: {
                projectId,
                userId,
                timestamp: parseFloat(timestamp) || 0,
                commentText,
            },
            include: {
                user: { select: { id: true, name: true, role: true } },
            },
        });

        res.status(201).json({ message: 'Comment added', comment });
    } catch (err) {
        next(err);
    }
};

export const getComments = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;

        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                OR: [{ ownerId: userId }, { clientId: userId }],
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const comments = await prisma.comment.findMany({
            where: { projectId },
            include: {
                user: { select: { id: true, name: true, role: true } },
            },
            orderBy: { timestamp: 'asc' },
        });

        res.json({ comments });
    } catch (err) {
        next(err);
    }
};

export const resolveComment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { commentId } = req.params;

        const comment = await prisma.comment.findUnique({ where: { id: commentId } });
        if (!comment) {
            res.status(404).json({ error: 'Comment not found' });
            return;
        }

        const updated = await prisma.comment.update({
            where: { id: commentId },
            data: { resolved: true },
        });

        res.json({ message: 'Comment resolved', comment: updated });
    } catch (err) {
        next(err);
    }
};

export const deleteComment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { commentId } = req.params;
        const userId = req.user!.id;

        const comment = await prisma.comment.findFirst({
            where: { id: commentId, userId },
        });

        if (!comment) {
            res.status(404).json({ error: 'Comment not found or unauthorized' });
            return;
        }

        await prisma.comment.delete({ where: { id: commentId } });
        res.json({ message: 'Comment deleted' });
    } catch (err) {
        next(err);
    }
};
