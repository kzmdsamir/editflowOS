import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';

const generateToken = (userId: string): string => {
    return jwt.sign({ userId }, process.env.JWT_SECRET!, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    } as jwt.SignOptions);
};

export const register = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { name, email, password, role, studioId } = req.body;

        if (!name || !email || !password) {
            res.status(400).json({ error: 'Name, email, and password are required' });
            return;
        }

        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) {
            res.status(409).json({ error: 'Email already registered' });
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const user = await prisma.$transaction(async (tx) => {
            // Check for pending invite
            const invite = await tx.studioInvite.findFirst({
                where: { email, status: 'pending' },
                orderBy: { createdAt: 'desc' }
            });

            const newUser = await tx.user.create({
                data: {
                    name,
                    email,
                    password: hashedPassword,
                    role: invite ? invite.role : (role || 'editor'),
                    studioId: invite ? invite.studioId : (role !== 'owner' ? studioId : undefined),
                },
            });

            if (invite) {
                await tx.studioInvite.update({
                    where: { id: invite.id },
                    data: { status: 'accepted' }
                });

                // Automatically assign to project if invite was project-specific
                if (invite.projectId) {
                    console.log(`[Register] Auto-assigning user ${newUser.id} to project ${invite.projectId}`);
                    await tx.projectMember.upsert({
                        where: { projectId_userId: { projectId: invite.projectId, userId: newUser.id } },
                        update: { role: invite.role },
                        create: { projectId: invite.projectId, userId: newUser.id, role: invite.role }
                    });
                }
            }

            if (newUser.role === 'owner' && !invite) {
                const studio = await tx.studio.create({
                    data: {
                        name: `${name}'s Studio`,
                        ownerId: newUser.id,
                    },
                });

                return await tx.user.update({
                    where: { id: newUser.id },
                    data: { studioId: studio.id },
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        role: true,
                        subscriptionPlan: true,
                        studioId: true,
                        createdAt: true,
                    },
                });
            }

            return newUser;
        });

        const token = generateToken(user.id);

        res.status(201).json({
            message: 'Registration successful',
            token,
            user,
        });
    } catch (err) {
        next(err);
    }
};

export const login = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            res.status(400).json({ error: 'Email and password are required' });
            return;
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        const token = generateToken(user.id);

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                subscriptionPlan: user.subscriptionPlan,
                studioId: user.studioId,
            },
        });
    } catch (err) {
        next(err);
    }
};

export const getMe = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user!.id },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                subscriptionPlan: true,
                storageLimit: true,
                studioId: true,
                createdAt: true,
            },
        });

        if (!user) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        res.json({ user });
    } catch (err) {
        next(err);
    }
};
