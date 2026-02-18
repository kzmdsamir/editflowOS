import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import path from 'path';
import fs from 'fs';

export const uploadFile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { fileType } = req.body;
        const userId = req.user!.id;

        if (!req.file) {
            res.status(400).json({ error: 'No file uploaded' });
            return;
        }

        const validFileTypes = ['raw', 'export', 'final'];
        if (!validFileTypes.includes(fileType)) {
            res.status(400).json({ error: 'Invalid fileType. Must be: raw, export, or final' });
            return;
        }

        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                OR: [
                    { ownerId: userId },
                    { editors: { some: { userId } } },
                    { clients: { some: { userId } } }
                ],
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        // Permission check based on matrix
        const role = req.user!.role;
        if (fileType === 'raw' && role !== 'client') {
            res.status(403).json({ error: 'Only clients can upload raw footage' });
            return;
        }
        if (fileType === 'export' && role !== 'editor') {
            res.status(403).json({ error: 'Only editors can upload exports' });
            return;
        }
        if (fileType === 'final' && role !== 'editor' && role !== 'owner') {
            res.status(403).json({ error: 'Only editors or owners can upload final files' });
            return;
        }

        const file = await prisma.file.create({
            data: {
                projectId,
                fileType: fileType as 'raw' | 'export' | 'final',
                filePath: req.file.path.replace(/\\/g, '/'),
                fileName: req.file.originalname,
                mimeType: req.file.mimetype,
                size: BigInt(req.file.size),
            },
        });

        res.status(201).json({
            message: 'File uploaded successfully',
            file: {
                ...file,
                size: file.size.toString(),
            },
        });
    } catch (err) {
        next(err);
    }
};

export const getFiles = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;

        const project = await prisma.project.findFirst({
            where: {
                id: projectId,
                OR: [
                    { ownerId: userId },
                    { editors: { some: { userId } } },
                    { clients: { some: { userId } } }
                ],
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const files = await prisma.file.findMany({
            where: { projectId },
            orderBy: { createdAt: 'desc' },
        });

        res.json({
            files: files.map((f) => ({ ...f, size: f.size.toString() })),
        });
    } catch (err) {
        next(err);
    }
};

export const downloadFile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { fileId } = req.params;
        const userId = req.user!.id;

        const file = await prisma.file.findUnique({
            where: { id: fileId },
            include: {
                project: {
                    include: { payment: true },
                },
            },
        });

        if (!file) {
            res.status(404).json({ error: 'File not found' });
            return;
        }

        // Check access
        const project = await prisma.project.findFirst({
            where: {
                id: file.projectId,
                OR: [
                    { ownerId: userId },
                    { editors: { some: { userId } } },
                    { clients: { some: { userId } } }
                ],
            },
            include: { payment: true }
        });

        if (!project) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        // Payment lock for final files
        if (file.fileType === 'final') {
            const payment = project.payment;
            if (!payment || payment.status !== 'paid') {
                res.status(402).json({
                    error: 'Payment required',
                    message: 'Payment integration under development. Final files are locked until payment is confirmed.',
                    paymentStatus: payment?.status || 'none',
                });
                return;
            }
        }

        const absolutePath = path.resolve(file.filePath);
        if (!fs.existsSync(absolutePath)) {
            res.status(404).json({ error: 'File not found on disk' });
            return;
        }

        res.download(absolutePath, file.fileName);
    } catch (err) {
        next(err);
    }
};

export const deleteFile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { fileId } = req.params;
        const userId = req.user!.id;

        const file = await prisma.file.findUnique({
            where: { id: fileId },
            include: { project: { select: { ownerId: true } } },
        });

        if (!file || file.project.ownerId !== userId) {
            res.status(404).json({ error: 'File not found or unauthorized' });
            return;
        }

        // Remove from disk
        const absolutePath = path.resolve(file.filePath);
        if (fs.existsSync(absolutePath)) {
            fs.unlinkSync(absolutePath);
        }

        await prisma.file.delete({ where: { id: fileId } });
        res.json({ message: 'File deleted' });
    } catch (err) {
        next(err);
    }
};

export const streamFile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { fileId } = req.params;
        const userId = req.user!.id;

        const file = await prisma.file.findUnique({
            where: { id: fileId },
            include: { project: { select: { ownerId: true, clients: { select: { userId: true } } } } },
        });

        if (!file) {
            res.status(404).json({ error: 'File not found' });
            return;
        }

        // Check access
        const project = await prisma.project.findFirst({
            where: {
                id: file.projectId,
                OR: [
                    { ownerId: userId },
                    { editors: { some: { userId } } },
                    { clients: { some: { userId } } }
                ],
            },
        });

        if (!project) {
            res.status(403).json({ error: 'Access denied' });
            return;
        }

        const absolutePath = path.resolve(file.filePath);
        if (!fs.existsSync(absolutePath)) {
            res.status(404).json({ error: 'File not found on disk' });
            return;
        }

        const stat = fs.statSync(absolutePath);
        const fileSize = stat.size;
        const range = req.headers.range;

        if (range) {
            const parts = range.replace(/bytes=/, '').split('-');
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
            const chunkSize = end - start + 1;
            const fileStream = fs.createReadStream(absolutePath, { start, end });

            res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize,
                'Content-Type': file.mimeType || 'video/mp4',
            });
            fileStream.pipe(res);
        } else {
            res.writeHead(200, {
                'Content-Length': fileSize,
                'Content-Type': file.mimeType || 'video/mp4',
            });
            fs.createReadStream(absolutePath).pipe(res);
        }
    } catch (err) {
        next(err);
    }
};
