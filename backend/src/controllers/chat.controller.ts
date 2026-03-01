import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';

// GET /projects/:projectId/chat — fetch last 50 messages (client + owner in this project)
export const getChatMessages = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;

        // Verify project access
        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                OR: [
                    { ownerId: userId },
                    { members: { some: { userId } } },
                ],
            },
        });

        if (!project) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const messages = await prisma.chatMessage.findMany({
            where: { projectId },
            include: {
                user: { select: { id: true, name: true, role: true } },
            },
            orderBy: { createdAt: 'asc' },
            take: 50,
        });

        res.json({ messages });
    } catch (err) {
        next(err);
    }
};

// POST /projects/:projectId/chat — send a message
export const postChatMessage = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { text } = req.body;

        if (!text?.trim()) {
            res.status(400).json({ error: 'Message text is required' });
            return;
        }

        // Only client and owner can use the private chat
        if (role !== 'client' && role !== 'owner') {
            res.status(403).json({ error: 'Only clients and studio owners can use the private chat' });
            return;
        }

        // Verify project access
        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                OR: [
                    { ownerId: userId },
                    { members: { some: { userId } } },
                ],
            },
        });

        if (!project) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const message = await prisma.chatMessage.create({
            data: { projectId, userId, text: text.trim() },
            include: {
                user: { select: { id: true, name: true, role: true } },
            },
        });

        res.status(201).json({ message });
    } catch (err) {
        next(err);
    }
};
