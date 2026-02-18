import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';

const MOCK_MESSAGE = 'Payment integration under development.';

export const createPayment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { amount } = req.body;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const existing = await prisma.payment.findUnique({ where: { projectId } });
        if (existing) {
            res.status(409).json({ error: 'Payment record already exists for this project' });
            return;
        }

        const payment = await prisma.payment.create({
            data: {
                projectId,
                amount: parseFloat(amount) || 0,
                status: 'pending',
                note: MOCK_MESSAGE,
            },
        });

        res.status(201).json({
            message: MOCK_MESSAGE,
            payment: { ...payment, amount: payment.amount.toString() },
        });
    } catch (err) {
        next(err);
    }
};

export const updatePaymentStatus = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { status } = req.body;

        if (!['pending', 'paid'].includes(status)) {
            res.status(400).json({ error: 'Status must be: pending or paid' });
            return;
        }

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const payment = await prisma.payment.update({
            where: { projectId },
            data: {
                status,
                paymentDate: status === 'paid' ? new Date() : null,
                note: MOCK_MESSAGE,
            },
        });

        res.json({
            message: MOCK_MESSAGE,
            payment: { ...payment, amount: payment.amount.toString() },
        });
    } catch (err) {
        next(err);
    }
};

export const checkPaymentBeforeDownload = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;

        const payment = await prisma.payment.findUnique({ where: { projectId } });

        res.json({
            message: MOCK_MESSAGE,
            projectId,
            paymentStatus: payment?.status || 'none',
            canDownload: payment?.status === 'paid',
            note: MOCK_MESSAGE,
        });
    } catch (err) {
        next(err);
    }
};

export const getPayment = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;

        const payment = await prisma.payment.findUnique({ where: { projectId } });

        if (!payment) {
            res.status(404).json({ error: 'No payment record found' });
            return;
        }

        res.json({
            payment: { ...payment, amount: payment.amount.toString() },
            message: MOCK_MESSAGE,
        });
    } catch (err) {
        next(err);
    }
};
