import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { getIO } from '../socket';

/** Create a notification and emit it over Socket.IO */
export async function createNotification(
    userId: string,
    type: string,
    message: string,
    link?: string,
    relatedId?: string,
) {
    try {
        const notif = await prisma.notification.create({
            data: { userId, type, message, link: link || null, relatedId: relatedId || null },
        });
        try {
            getIO().to(`user:${userId}`).emit('notification:new', notif);
        } catch { /* socket not ready */ }
        return notif;
    } catch { return null; }
}

// GET /notifications
export const getNotifications = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const userId = req.user!.id;
        const notifications = await prisma.notification.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 30,
        });
        const unreadCount = notifications.filter(n => !n.isRead).length;
        res.json({ notifications, unreadCount });
    } catch (err) { next(err); }
};

// PATCH /notifications/:id/read
export const markRead = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const userId = req.user!.id;
        await prisma.notification.updateMany({ where: { id, userId }, data: { isRead: true } });
        res.json({ ok: true });
    } catch (err) { next(err); }
};

// PATCH /notifications/read-all
export const markAllRead = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const userId = req.user!.id;
        await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
        res.json({ ok: true });
    } catch (err) { next(err); }
};
