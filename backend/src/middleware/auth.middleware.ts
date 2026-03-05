import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';

export interface AuthRequest extends Request {
    user?: {
        id: string;
        name: string;
        email: string;
        role: string;
        subscriptionPlan: string;
        studioId?: string | null;
    };
}

export const authenticate = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        let token: string | undefined;
        const authHeader = req.headers.authorization;

        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.split(' ')[1];
        } else if (req.query.token) {
            token = req.query.token as string;
        }

        if (!token) {
            res.status(401).json({ error: 'No token provided' });
            return;
        }

        const secret = process.env.JWT_SECRET!;
        const decoded = jwt.verify(token, secret) as { userId: string };

        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: { id: true, name: true, email: true, role: true, subscriptionPlan: true, studioId: true },
        });

        if (!user) {
            res.status(401).json({ error: 'User not found' });
            return;
        }

        req.user = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            subscriptionPlan: user.subscriptionPlan,
            studioId: user.studioId,
        };
        next();
    } catch {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
};

export const authenticateOptional = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        let token: string | undefined;
        const authHeader = req.headers.authorization;

        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.split(' ')[1];
        } else if (req.query.token) {
            token = req.query.token as string;
        }

        if (!token) {
            next();
            return;
        }

        const secret = process.env.JWT_SECRET!;
        const decoded = jwt.verify(token, secret) as { userId: string };

        const user = await prisma.user.findUnique({
            where: { id: decoded.userId },
            select: { id: true, name: true, email: true, role: true, subscriptionPlan: true, studioId: true },
        });

        if (user) {
            req.user = {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                subscriptionPlan: user.subscriptionPlan,
                studioId: user.studioId,
            };
        }
        next();
    } catch {
        next();
    }
};


export const requireRole = (...roles: string[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        if (!roles.includes(req.user.role)) {
            res.status(403).json({ error: 'Forbidden: insufficient permissions' });
            return;
        }
        next();
    };
};

export const authorizeProject = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;

        if (!projectId) {
            res.status(400).json({ error: 'Project ID is required' });
            return;
        }

        const project = await prisma.project.findUnique({
            where: { id: projectId },
            include: {
                members: { where: { userId: userId } },
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found' });
            return;
        }

        const isOwner = project.ownerId === userId;
        const isMember = project.members.length > 0;

        if (isOwner || isMember) {
            next();
            return;
        }

        res.status(403).json({ error: 'Access denied: You are not part of this project' });
    } catch (err) {
        next(err);
    }
};
