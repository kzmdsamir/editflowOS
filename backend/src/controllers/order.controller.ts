import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';

// POST /projects/:projectId/orders
export const createOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { title, description, externalLink } = req.body;

        if (role !== 'client' && role !== 'owner') {
            res.status(403).json({ error: 'Only clients and owners can create orders' });
            return;
        }
        if (!title?.trim()) {
            res.status(400).json({ error: 'Order title is required' });
            return;
        }

        const project = await prisma.project.findFirst({
            where: { id: projectId, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
        });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const order = await prisma.order.create({
            data: {
                projectId,
                clientId: userId,
                title: title.trim(),
                description: description?.trim() || null,
                externalLink: externalLink?.trim() || null,
                status: 'pending',
            },
            include: {
                client: { select: { id: true, name: true, role: true } },
                rawFile: { select: { id: true, fileName: true, fileType: true } },
            },
        });

        res.status(201).json({ message: 'Order created', order });
    } catch (err) { next(err); }
};

// GET /projects/:projectId/orders
export const getOrders = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;

        const project = await prisma.project.findFirst({
            where: { id: projectId, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
        });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const orders = await prisma.order.findMany({
            where: { projectId },
            include: {
                client: { select: { id: true, name: true, role: true } },
                rawFile: { select: { id: true, fileName: true, fileType: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        res.json({ orders });
    } catch (err) { next(err); }
};

// PATCH /projects/:projectId/orders/:orderId
export const updateOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { orderId, projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { status, title, description, externalLink, rawFileId } = req.body;

        // Clients can only update their own orders; owners/editors can update status
        const order = await prisma.order.findFirst({
            where: { id: orderId, projectId },
        });
        if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

        const isOwnerOrEditor = role === 'owner' || role === 'editor';
        const isCreator = order.clientId === userId;

        if (!isOwnerOrEditor && !isCreator) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const data: Record<string, unknown> = {};
        if (status && isOwnerOrEditor) data.status = status;
        if (title && isCreator) data.title = title.trim();
        if (description !== undefined && isCreator) data.description = description?.trim() || null;
        if (externalLink !== undefined && isCreator) data.externalLink = externalLink?.trim() || null;
        if (rawFileId !== undefined && isCreator) data.rawFileId = rawFileId || null;

        const updated = await prisma.order.update({
            where: { id: orderId },
            data,
            include: {
                client: { select: { id: true, name: true, role: true } },
                rawFile: { select: { id: true, fileName: true, fileType: true } },
            },
        });

        res.json({ message: 'Order updated', order: updated });
    } catch (err) { next(err); }
};
