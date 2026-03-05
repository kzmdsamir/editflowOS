import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { getIO } from '../socket';
import { createNotification } from './notification.controller';

const ORDER_STATUSES = ['pending', 'accepted', 'working', 'on_hold', 'in_review', 'delivered', 'completed', 'archived', 'declined'];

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
            // Export approval state machine — REQUIRED for owner gate to work
            reviewStatus: true, revisionNote: true, version: true,
        },
        orderBy: { createdAt: 'asc' as const },
    },
};

/** Strip financial fields for editors — they only see their own editorPay */
function filterOrderForRole(order: any, role: string, userId: string): any {
    if (role === 'editor') {
        const isAssigned = order.assignedEditorId === userId;
        return {
            ...order,
            proposedAmount: null,
            receivedAmount: null,
            editorPay: isAssigned ? order.editorPay : null,
        };
    }
    return order;
}

// POST /projects/:projectId/orders
export const createOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { title, description, externalLink, proposedAmount } = req.body;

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
            include: { owner: { select: { id: true } } },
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
                proposedAmount: proposedAmount ? parseFloat(proposedAmount) : null,
            },
            include: orderInclude,
        });

        // Notify studio owner if client created order
        if (role === 'client' && project.ownerId !== userId) {
            await createNotification(
                project.ownerId,
                'order_created',
                `New order "${title.trim()}" created by ${req.user!.name}`,
                `/projects/${projectId}`,
                order.id,
            );
        }

        emitOrderUpdate(projectId, 'order:created', { order });
        res.status(201).json({ message: 'Order created', order });
    } catch (err) { next(err); }
};

// GET /projects/:projectId/orders
export const getOrders = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;

        const project = await prisma.project.findFirst({
            where: { id: projectId, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
        });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const orders = await prisma.order.findMany({
            where: { projectId },
            include: orderInclude,
            orderBy: { createdAt: 'desc' },
        });

        const filtered = orders.map(o => filterOrderForRole(o, role, userId));
        res.json({ orders: filtered });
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

        // Notify client
        await createNotification(
            order.clientId,
            'order_accepted',
            `Your order "${order.title}" has been accepted!`,
            `/projects/${projectId}`,
            orderId,
        );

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

        await createNotification(
            order.clientId,
            'order_declined',
            `Your order "${order.title}" was declined.${reason ? ` Reason: ${reason.trim()}` : ''}`,
            `/projects/${projectId}`,
            orderId,
        );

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

        const updated = await prisma.order.update({
            where: { id: orderId },
            data: { assignedEditorId: editorId || null },
            include: orderInclude,
        });

        // Notify assigned editor
        if (editorId) {
            await createNotification(
                editorId,
                'order_assigned',
                `You've been assigned to order "${order.title}"`,
                `/projects/${projectId}`,
                orderId,
            );
        }

        emitOrderUpdate(projectId, 'order:status_updated', { order: updated });
        res.json({ message: 'Editor assigned', order: updated });
    } catch (err) { next(err); }
};

// PATCH /projects/:projectId/orders/:orderId — status progression + metadata + financials
export const updateOrder = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { orderId, projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { status, title, description, externalLink, rawFileId, proposedAmount, receivedAmount, editorPay } = req.body;

        const order = await prisma.order.findFirst({ where: { id: orderId, projectId } });
        if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

        const isOwner = role === 'owner';
        const isEditor = role === 'editor';
        const isCreator = order.clientId === userId;

        if (!isOwner && !isEditor && !isCreator) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const data: Record<string, unknown> = {};

        // Status — owner/editor only
        if (status && (isOwner || isEditor)) {
            if (!ORDER_STATUSES.includes(status)) {
                res.status(400).json({ error: `Invalid status '${status}'` });
                return;
            }
            data.status = status;
        }

        // Metadata — creator (client) only
        if (title && isCreator) data.title = title.trim();
        if (description !== undefined && isCreator) data.description = description?.trim() || null;
        if (externalLink !== undefined && isCreator) data.externalLink = externalLink?.trim() || null;
        if (rawFileId !== undefined && isCreator) data.rawFileId = rawFileId || null;
        if (proposedAmount !== undefined && isCreator) data.proposedAmount = proposedAmount ? parseFloat(proposedAmount) : null;

        // Financial — owner only
        if (receivedAmount !== undefined && isOwner) {
            data.receivedAmount = receivedAmount !== null && receivedAmount !== '' ? parseFloat(receivedAmount) : null;
            // Emit financial update
            emitOrderUpdate(projectId, 'order:financial_updated', { orderId, receivedAmount: data.receivedAmount });
        }
        if (editorPay !== undefined && isOwner) {
            data.editorPay = editorPay !== null && editorPay !== '' ? parseFloat(editorPay) : null;
        }
        // editorPaidAmount: amount already paid to editor (tracks partial/full payment)
        if (req.body.editorPaidAmount !== undefined && isOwner) {
            data.editorPaidAmount = req.body.editorPaidAmount !== null && req.body.editorPaidAmount !== ''
                ? parseFloat(req.body.editorPaidAmount)
                : null;
        }

        const updated = await prisma.order.update({
            where: { id: orderId },
            data,
            include: orderInclude,
        });

        // Notify on status change
        if (status && data.status) {
            // Editor gets notified when status changes to working (they've been tasked)
            if (status === 'working' && updated.assignedEditorId) {
                await createNotification(
                    updated.assignedEditorId,
                    'status_changed',
                    `Order "${updated.title}" is now Working — you can begin editing`,
                    `/projects/${projectId}`,
                    orderId,
                );
            }
            // Client notified on in_review, delivered, completed
            if (['in_review', 'delivered', 'completed'].includes(status)) {
                const statusLabel: Record<string, string> = {
                    in_review: 'In Review', delivered: 'Delivered', completed: 'Completed',
                };
                await createNotification(
                    order.clientId,
                    'status_changed',
                    `Order "${order.title}" status updated to ${statusLabel[status] || status}`,
                    `/projects/${projectId}`,
                    orderId,
                );
            }
        }

        // Notify client if client payment updated
        if ((receivedAmount !== undefined) && isOwner) {
            await createNotification(
                order.clientId,
                'payment_update',
                `Payment updated for order "${order.title}"`,
                `/projects/${projectId}`,
                orderId,
            );
        }

        // Notify editor if their pay was updated
        if ((req.body.editorPaidAmount !== undefined || editorPay !== undefined) && isOwner && updated.assignedEditorId) {
            await createNotification(
                updated.assignedEditorId,
                'payment_update',
                `Your payment for order "${order.title}" has been updated`,
                `/projects/${projectId}`,
                orderId,
            );
        }

        emitOrderUpdate(projectId, 'order:status_updated', { order: filterOrderForRole(updated, role, userId) });
        res.json({ message: 'Order updated', order: filterOrderForRole(updated, role, userId) });
    } catch (err) { next(err); }
};
