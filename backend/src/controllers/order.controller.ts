import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { getIO } from '../socket';

const ORDER_STATUSES = ['pending', 'accepted', 'working', 'in_review', 'delivered', 'completed', 'archived', 'declined'];

function emitOrderUpdate(projectId: string, event: string, data: unknown) {
    try { getIO().to(`project:${projectId}`).emit(event, data); } catch { /* socket not init */ }
}

const orderInclude = {
    client: { select: { id: true, name: true, role: true } },
    assignedEditor: { select: { id: true, name: true, role: true } },
    rawFile: { select: { id: true, fileName: true, fileType: true } },
    files: {
        select: {
            id: true, fileName: true, fileType: true,
            mimeType: true, size: true, orderId: true,
            uploadedById: true, createdAt: true,
        },
        orderBy: { createdAt: 'asc' as const },
    },
};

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
            include: orderInclude,
        });

        emitOrderUpdate(projectId, 'order:created', { order });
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
            include: orderInclude,
            orderBy: { createdAt: 'desc' },
        });

        res.json({ orders });
    } catch (err) { next(err); }
};

// POST /projects/:projectId/orders/:orderId/accept — Owner only
export const acceptOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId, orderId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;

        if (role !== 'owner') {
            res.status(403).json({ error: 'Only the studio owner can accept orders' });
            return;
        }

        const project = await prisma.project.findFirst({ where: { id: projectId, ownerId: userId } });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const order = await prisma.order.findFirst({ where: { id: orderId, projectId } });
        if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
        if (order.status !== 'pending') {
            res.status(400).json({ error: `Cannot accept an order with status '${order.status}'` });
            return;
        }

        const updated = await prisma.order.update({
            where: { id: orderId },
            data: { status: 'accepted', declineReason: null },
            include: orderInclude,
        });

        emitOrderUpdate(projectId, 'order:accepted', { order: updated });
        res.json({ message: 'Order accepted', order: updated });
    } catch (err) { next(err); }
};

// POST /projects/:projectId/orders/:orderId/decline — Owner only
export const declineOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId, orderId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { reason } = req.body;

        if (role !== 'owner') {
            res.status(403).json({ error: 'Only the studio owner can decline orders' });
            return;
        }

        const project = await prisma.project.findFirst({ where: { id: projectId, ownerId: userId } });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const order = await prisma.order.findFirst({ where: { id: orderId, projectId } });
        if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

        const updated = await prisma.order.update({
            where: { id: orderId },
            data: { status: 'declined', declineReason: reason?.trim() || null },
            include: orderInclude,
        });

        emitOrderUpdate(projectId, 'order:status_updated', { order: updated });
        res.json({ message: 'Order declined', order: updated });
    } catch (err) { next(err); }
};

// POST /projects/:projectId/orders/:orderId/assign-editor — Owner only
export const assignEditorToOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId, orderId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { editorId } = req.body;

        if (role !== 'owner') {
            res.status(403).json({ error: 'Only the studio owner can assign editors' });
            return;
        }

        const project = await prisma.project.findFirst({ where: { id: projectId, ownerId: userId } });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const order = await prisma.order.findFirst({ where: { id: orderId, projectId } });
        if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

        // editorId null = unassign
        const updated = await prisma.order.update({
            where: { id: orderId },
            data: { assignedEditorId: editorId || null },
            include: orderInclude,
        });

        emitOrderUpdate(projectId, 'order:status_updated', { order: updated });
        res.json({ message: 'Editor assigned', order: updated });
    } catch (err) { next(err); }
};

// PATCH /projects/:projectId/orders/:orderId — status progression + metadata
export const updateOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { orderId, projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { status, title, description, externalLink, rawFileId } = req.body;

        const order = await prisma.order.findFirst({ where: { id: orderId, projectId } });
        if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

        const isOwnerOrEditor = role === 'owner' || role === 'editor';
        const isCreator = order.clientId === userId;

        if (!isOwnerOrEditor && !isCreator) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const data: Record<string, unknown> = {};
        if (status && isOwnerOrEditor) {
            if (!ORDER_STATUSES.includes(status)) {
                res.status(400).json({ error: `Invalid status '${status}'` });
                return;
            }
            data.status = status;
        }
        if (title && isCreator) data.title = title.trim();
        if (description !== undefined && isCreator) data.description = description?.trim() || null;
        if (externalLink !== undefined && isCreator) data.externalLink = externalLink?.trim() || null;
        if (rawFileId !== undefined && isCreator) data.rawFileId = rawFileId || null;

        const updated = await prisma.order.update({
            where: { id: orderId },
            data,
            include: orderInclude,
        });

        emitOrderUpdate(projectId, 'order:status_updated', { order: updated });
        res.json({ message: 'Order updated', order: updated });
    } catch (err) { next(err); }
};
