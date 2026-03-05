import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import fs from 'fs';
import path from 'path';

const createProjectFolders = (ownerId: string, projectId: string): void => {
    const basePath = process.env.STORAGE_PATH || './storage';
    const projectPath = path.join(basePath, ownerId, projectId);
    ['raw', 'exports', 'final'].forEach((folder) => {
        fs.mkdirSync(path.join(projectPath, folder), { recursive: true });
    });
};

export const createProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { name, description, clientId, editorId, deadline, revisionLimit } = req.body;
        const ownerId = req.user!.id;
        const studioId = req.user!.studioId;
        const role = req.user!.role;

        if (role !== 'owner') {
            res.status(403).json({ error: 'Only studio owners can create projects' });
            return;
        }

        if (!name) {
            res.status(400).json({ error: 'Project name is required' });
            return;
        }

        const project = await prisma.project.create({
            data: {
                name,
                description,
                ownerId,
                studioId,
                deadline: deadline ? new Date(deadline) : null,
                revisionLimit: revisionLimit ? parseInt(revisionLimit) : 3,
                members: {
                    create: [
                        ...(editorId ? [{ userId: editorId, role: 'editor' as const }] : []),
                        ...(clientId ? [{ userId: clientId, role: 'client' as const }] : [])
                    ]
                }
            },
            include: {
                owner: { select: { id: true, name: true, email: true } },
                members: { include: { user: { select: { id: true, name: true, email: true } } } },
            },
        });

        // Auto-generate storage folders
        createProjectFolders(ownerId, project.id);

        res.status(201).json({ message: 'Project created', project });
    } catch (err) {
        next(err);
    }
};

export const getProjects = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const userId = req.user!.id;
        const role = req.user!.role;

        const projects = await prisma.project.findMany({
            where: {
                OR: [
                    { ownerId: userId },
                    { members: { some: { userId } } }
                ]
            },
            include: {
                owner: { select: { id: true, name: true, email: true } },
                members: { include: { user: { select: { id: true, name: true, email: true } } } },
                _count: { select: { files: true, comments: true } },
                payment: { select: { status: true, amount: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        res.json({ projects });
    } catch (err) {
        next(err);
    }
};

export const getProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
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
            include: {
                owner: { select: { id: true, name: true, email: true } },
                members: { include: { user: { select: { id: true, name: true, email: true } } } },
                files: {
                    include: {
                        uploadedBy: { select: { id: true, name: true, role: true } },
                    },
                    orderBy: { createdAt: 'desc' as const },
                },
                comments: {
                    include: { user: { select: { id: true, name: true, role: true } } },
                    orderBy: { timestamp: 'asc' },
                },
                payment: true,
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found' });
            return;
        }

        res.json({ project });
    } catch (err) {
        next(err);
    }
};

export const updateProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { name, description, deadline, revisionLimit, status } = req.body;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const updated = await prisma.project.update({
            where: { id: projectId },
            data: {
                ...(name && { name }),
                ...(description !== undefined && { description }),
                ...(deadline && { deadline: new Date(deadline) }),
                ...(revisionLimit && { revisionLimit: parseInt(revisionLimit) }),
                ...(status && { status }),
            },
        });

        res.json({ message: 'Project updated', project: updated });
    } catch (err) {
        next(err);
    }
};

export const deleteProject = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        await prisma.project.delete({ where: { id: projectId } });

        // Optionally remove storage folder
        const storagePath = path.join(
            process.env.STORAGE_PATH || './storage',
            project.ownerId,
            projectId
        );
        if (fs.existsSync(storagePath)) {
            fs.rmSync(storagePath, { recursive: true, force: true });
        }

        res.json({ message: 'Project deleted' });
    } catch (err) {
        next(err);
    }
};

export const assignEditor = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { userId } = req.body;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id }
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        await prisma.projectMember.upsert({
            where: {
                projectId_userId: { projectId, userId }
            },
            update: { role: 'editor' },
            create: { projectId, userId, role: 'editor' }
        });

        res.json({ message: 'Editor assigned' });
    } catch (err) {
        next(err);
    }
};

export const removeEditor = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId, userId } = req.params;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id }
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        await prisma.projectMember.deleteMany({
            where: { projectId, userId, role: 'editor' }
        });

        res.json({ message: 'Editor removed' });
    } catch (err) {
        next(err);
    }
};

export const shareClient = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { userId } = req.body;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id }
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        await prisma.projectMember.upsert({
            where: {
                projectId_userId: { projectId, userId }
            },
            update: { role: 'client' },
            create: { projectId, userId, role: 'client' }
        });

        res.json({ message: 'Project shared with client' });
    } catch (err) {
        next(err);
    }
};

export const removeClient = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId, userId } = req.params;

        const project = await prisma.project.findFirst({
            where: { id: projectId, ownerId: req.user!.id }
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        await prisma.projectMember.deleteMany({
            where: { projectId, userId, role: 'client' }
        });

        res.json({ message: 'Client removed from project' });
    } catch (err) {
        next(err);
    }
};

export const incrementRevision = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;

        const project = await prisma.project.update({
            where: { id: projectId },
            data: { revisionUsed: { increment: 1 } },
            select: { revisionUsed: true, revisionLimit: true },
        });

        res.json({ message: 'Revision incremented', ...project });
    } catch (err) {
        next(err);
    }
};

export const submitRevision = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;

        // 1. Publish all draft comments for this user
        const { count } = await prisma.comment.updateMany({
            where: { projectId, userId, isDraft: true },
            data: { isDraft: false },
        });

        // 2. Demote all 'review' files back to 'export' so the Active Review Hero disappears
        await prisma.file.updateMany({
            where: { projectId, fileType: 'review' },
            data: { fileType: 'export' },
        });

        // 3. Increment revision counter and reset project to active
        const project = await prisma.project.update({
            where: { id: projectId },
            data: {
                revisionUsed: { increment: 1 },
                status: 'active'
            },
            select: { revisionUsed: true, revisionLimit: true, status: true },
        });

        res.json({ message: 'Revision submitted', commentsPublished: count, project });
    } catch (err) {
        next(err);
    }
};

/**
 * PATCH /api/projects/:projectId/owner-approval
 * Owner toggles whether their approval is required before exports go to client.
 * Body: { ownerApprovalRequired: boolean }
 */
export const updateOwnerApproval = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;
        const { ownerApprovalRequired } = req.body;

        if (typeof ownerApprovalRequired !== 'boolean') {
            res.status(400).json({ error: 'ownerApprovalRequired must be a boolean' });
            return;
        }

        const project = await prisma.project.findFirst({ where: { id: projectId, ownerId: userId } });
        if (!project) {
            res.status(403).json({ error: 'Only the project owner can change this setting' });
            return;
        }

        const updated = await prisma.project.update({
            where: { id: projectId },
            data: { ownerApprovalRequired },
            select: { id: true, ownerApprovalRequired: true },
        });

        res.json({ message: 'Setting updated', ownerApprovalRequired: updated.ownerApprovalRequired });
    } catch (err) { next(err); }
};
