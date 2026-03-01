import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';

export const addComment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { timestamp, commentText, isDraft } = req.body;
        const userId = req.user!.id;

        if (!commentText) {
            res.status(400).json({ error: 'Comment text is required' });
            return;
        }

        // Verify project access and role permission
        const role = req.user!.role;
        if (role !== 'client') {
            res.status(403).json({ error: 'Only clients can add comments feedback' });
            return;
        }

        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                members: { some: { userId, role: 'client' } }, // Per matrix, only client adds comments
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
                isDraft: isDraft === true,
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
                OR: [
                    { ownerId: userId },
                    { members: { some: { userId } } }
                ],
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const comments = await prisma.comment.findMany({
            where: {
                projectId,
                OR: [
                    { isDraft: false },
                    { isDraft: true, userId }
                ]
            },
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
        const role = req.user!.role;

        if (role !== 'editor') {
            res.status(403).json({ error: 'Only editors can resolve comments' });
            return;
        }

        const comment = await prisma.comment.findUnique({
            where: { id: commentId },
            include: { project: { include: { members: { where: { userId: req.user!.id, role: 'editor' } } } } }
        });

        if (!comment) {
            res.status(404).json({ error: 'Comment not found' });
            return;
        }

        // Verify editor is assigned to this project
        const isAssigned = comment.project.members.length > 0;
        if (!isAssigned) {
            res.status(403).json({ error: 'Access denied: You are not assigned to this project' });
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
