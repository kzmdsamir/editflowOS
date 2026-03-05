import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { createNotification } from './notification.controller';
import { getIO } from '../socket';
import path from 'path';
import fs from 'fs';

function emitFileUpdate(projectId: string, event: string, data: unknown) {
    try { getIO().to(`project:${projectId}`).emit(event, data); } catch { /* not ready */ }
}

export const uploadFile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const { fileType, notes, externalLinks, parentId, orderId } = req.body;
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
                    { members: { some: { userId } } }
                ],
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        // Permission check based on role x fileType matrix
        const role = req.user!.role;
        if (fileType === 'raw' && role !== 'client' && role !== 'owner') {
            res.status(403).json({ error: 'Only clients (or owners) can upload raw footage' });
            return;
        }
        if (fileType === 'export' && role !== 'editor' && role !== 'owner') {
            res.status(403).json({ error: 'Only editors (or owners) can upload exports' });
            return;
        }
        if (fileType === 'final' && role !== 'editor' && role !== 'owner') {
            res.status(403).json({ error: 'Only editors or owners can upload final files' });
            return;
        }

        // Validate orderId belongs to this project (if provided)
        if (orderId) {
            const order = await prisma.order.findFirst({ where: { id: orderId, projectId } });
            if (!order) {
                res.status(400).json({ error: 'Order not found in this project' });
                return;
            }
        }

        // Parse externalLinks if stringified
        let parsedLinks = null;
        if (externalLinks) {
            try {
                parsedLinks = typeof externalLinks === 'string' ? JSON.parse(externalLinks) : externalLinks;
            } catch (e) {
                // Ignore parse error
            }
        }

        // Store relative path only (avoids VARCHAR length overflow on long absolute paths)
        const relativePath = path.relative(process.cwd(), req.file.path).replace(/\\/g, '/');

        // Determine initial reviewStatus:
        // exports go to owner_review if ownerApprovalRequired is ON, else straight to client_review
        let reviewStatus: string | null = null;
        if (fileType === 'export') {
            reviewStatus = project.ownerApprovalRequired ? 'owner_review' : 'client_review';
        }

        const file = await prisma.file.create({
            data: {
                projectId,
                orderId: orderId || null,
                fileType: fileType as 'raw' | 'export' | 'final',
                filePath: relativePath,
                fileName: req.file.originalname,
                mimeType: req.file.mimetype,
                size: BigInt(req.file.size),
                notes: notes || null,
                externalLinks: parsedLinks || null,
                parentId: parentId || null,
                uploadedById: userId,
                reviewStatus: reviewStatus || null,
            },
        });

        // Notify studio owner when editor submits an export
        if (fileType === 'export' && role === 'editor') {
            await createNotification(
                project.ownerId,
                'export_submitted',
                `${req.user!.name} submitted a new export for review`,
                `/projects/${projectId}`,
                file.id,
            );
            emitFileUpdate(projectId, 'file:uploaded', { file: { ...file, size: file.size.toString() } });
        }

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
                    { members: { some: { userId } } }
                ],
            },
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        const files = await prisma.file.findMany({
            where: { projectId },
            include: {
                uploadedBy: { select: { id: true, name: true, role: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        res.json({
            files: files.map((f) => ({ ...f, size: f.size.toString() })),
        });
    } catch (err) {
        next(err);
    }
};

/**
 * GET /api/files/:projectId/final-review
 * Returns only 'export' and 'final' files uploaded by the Editor.
 * Visible to: Client, Editor, Studio Owner.
 */
export const getFinalReviewFiles = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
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
        });

        if (!project) {
            res.status(404).json({ error: 'Project not found or unauthorized' });
            return;
        }

        // Only return export/final files ─ i.e. editor output only
        const files = await prisma.file.findMany({
            where: {
                projectId,
                fileType: { in: ['export', 'final'] },
            },
            include: {
                uploadedBy: { select: { id: true, name: true, role: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        // Filter to only editor/owner uploads (exclude any client uploads tagged export/final by mistake)
        const reviewFiles = files.filter(
            (f) => f.uploadedBy?.role === 'editor' || f.uploadedBy?.role === 'owner'
        );

        res.json({
            files: reviewFiles.map((f) => ({ ...f, size: f.size.toString() })),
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
                    { members: { some: { userId } } }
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

/**
 * DELETE /api/files/:fileId
 * Permission rules:
 *  - Studio Owner: can delete any file in their project
 *  - Editor: can delete their own export/final uploads (cannot delete client raw footage)
 *  - Client: can delete their own raw uploads (cannot delete if fileType is 'final')
 */
export const deleteFile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { fileId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;

        const file = await prisma.file.findUnique({
            where: { id: fileId },
            include: { project: { select: { ownerId: true } } },
        });

        if (!file) {
            res.status(404).json({ error: 'File not found' });
            return;
        }

        const isProjectOwner = file.project.ownerId === userId;
        const isUploader = file.uploadedById === userId;

        // Studio Owner can delete anything
        if (role === 'owner' && isProjectOwner) {
            // allow
        } else if (isUploader) {
            // Editors can delete their own export/final; prevent deleting client raw via this guard
            // Clients can delete their own raw uploads but NOT their own final (should never happen)
            if (role === 'client' && file.fileType === 'final') {
                res.status(403).json({ error: 'Clients cannot delete approved final output' });
                return;
            }
        } else {
            res.status(403).json({ error: 'Unauthorized to delete this file' });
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

/**
 * PATCH /api/files/:fileId
 * Permission rules:
 *  - Studio Owner: can update any file metadata in their project
 *  - Editor: can update notes/externalLinks/fileType (export→final) on their own files
 *  - Client: can only update 'notes' (description) on their own raw uploads
 *  - fileType promotion: editor can promote export→final (submit for review). Cannot demote.
 */
export const updateFile = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { fileId } = req.params;
        const { notes, externalLinks, fileType } = req.body;
        const userId = req.user!.id;
        const role = req.user!.role;

        const file = await prisma.file.findUnique({
            where: { id: fileId },
            include: {
                project: {
                    select: {
                        ownerId: true,
                        members: { select: { userId: true, role: true } },
                    },
                },
            },
        });

        if (!file) {
            res.status(404).json({ error: 'File not found' });
            return;
        }

        const isProjectOwner = file.project.ownerId === userId;
        const isUploader = file.uploadedById === userId;
        const projectMember = file.project.members.find(m => m.userId === userId);
        const isProjectClient = role === 'client' && !!projectMember;

        // Authorization gate:
        // - Project owner: always allowed
        // - File uploader: allowed on their own files
        // - Project client: ONLY allowed if the action is approving the file (fileType → 'final')
        //   They cannot edit notes/links on files they didn't upload.
        const isClientApproving = isProjectClient && fileType === 'final' &&
            (file.fileType === 'review' || file.fileType === 'export') &&
            notes === undefined && externalLinks === undefined;

        if (!isProjectOwner && !isUploader && !isClientApproving) {
            res.status(403).json({ error: 'Unauthorized to modify this file' });
            return;
        }

        let parsedLinks = externalLinks;
        if (typeof externalLinks === 'string') {
            try { parsedLinks = JSON.parse(externalLinks); } catch (e) { /* ignore */ }
        }

        const dataToUpdate: Record<string, unknown> = {};

        if (notes !== undefined) dataToUpdate.notes = notes;

        // Clients can only update the description (notes) on their own files
        if (externalLinks !== undefined && role !== 'client') {
            dataToUpdate.externalLinks = parsedLinks;
        }

        // fileType promotion logic
        // Editor/Owner can promote: export -> review (submit for client review)
        // Client/Owner can promote: review -> final OR export -> final (approve deliverable)
        if (fileType !== undefined) {
            let isValid = false;

            if ((role === 'editor' || role === 'owner') && file.fileType === 'export' && fileType === 'review') {
                isValid = true;
            } else if ((role === 'client' || role === 'owner') && (file.fileType === 'review' || file.fileType === 'export') && fileType === 'final') {
                isValid = true;
            }

            if (!isValid) {
                res.status(403).json({
                    error: `Cannot transition from '${file.fileType}' to '${fileType}' for role '${role}'`,
                });
                return;
            }
            dataToUpdate.fileType = fileType;
        }

        const updatedFile = await prisma.file.update({
            where: { id: fileId },
            data: dataToUpdate,
        });

        res.json({ message: 'File updated', file: { ...updatedFile, size: updatedFile.size.toString() } });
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
            include: { project: { select: { ownerId: true, members: { select: { userId: true } } } } },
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
                    { members: { some: { userId } } }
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

/**
 * PATCH /api/files/:fileId/owner-review
 * Studio Owner approves an export for client review, or requests changes back to editor.
 * action: 'approve' | 'request_changes'
 * revisionNote: required when action = 'request_changes'
 */
export const ownerReviewExport = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { fileId } = req.params;
        const { action, revisionNote } = req.body; // action: 'approve' | 'request_changes'
        const userId = req.user!.id;
        const role = req.user!.role;

        if (role !== 'owner') {
            res.status(403).json({ error: 'Only studio owners can perform owner review' });
            return;
        }
        if (!['approve', 'request_changes'].includes(action)) {
            res.status(400).json({ error: 'action must be approve or request_changes' });
            return;
        }
        if (action === 'request_changes' && !revisionNote?.trim()) {
            res.status(400).json({ error: 'revisionNote is required when requesting changes' });
            return;
        }

        const file = await prisma.file.findUnique({
            where: { id: fileId },
            include: {
                project: { select: { ownerId: true } },
                order: { select: { id: true, title: true, clientId: true, assignedEditorId: true, projectId: true } },
            },
        });

        if (!file) { res.status(404).json({ error: 'File not found' }); return; }
        if (file.project.ownerId !== userId) { res.status(403).json({ error: 'Access denied' }); return; }
        if (file.reviewStatus !== 'owner_review') {
            res.status(400).json({ error: `File is not in owner_review state (current: ${file.reviewStatus})` });
            return;
        }

        const newStatus = action === 'approve' ? 'client_review' : 'revision_requested';

        const updated = await prisma.file.update({
            where: { id: fileId },
            data: {
                reviewStatus: newStatus,
                revisionNote: action === 'request_changes' ? revisionNote.trim() : null,
            },
        });

        const projectId = file.order?.projectId || file.projectId;
        emitFileUpdate(projectId, 'file:review_updated', { fileId, reviewStatus: newStatus, revisionNote: updated.revisionNote });

        if (action === 'approve') {
            // Notify client: export is ready for their review
            if (file.order?.clientId) {
                await createNotification(
                    file.order.clientId,
                    'export_approved_for_client',
                    `An export is ready for your review on order "${file.order.title}"`,
                    `/projects/${projectId}`,
                    file.order.id,
                );
            }
        } else {
            // Notify editor: owner requested changes
            if (file.order?.assignedEditorId) {
                await createNotification(
                    file.order.assignedEditorId,
                    'export_changes_requested',
                    `Studio owner requested changes on your export: "${revisionNote.trim()}"`,
                    `/projects/${projectId}`,
                    file.order.id,
                );
            }
        }

        res.json({ message: `Export ${action === 'approve' ? 'approved for client' : 'sent back to editor'}`, file: { ...updated, size: updated.size.toString() } });
    } catch (err) { next(err); }
};

/**
 * PATCH /api/files/:fileId/client-review
 * Client approves an export or requests a revision (with required note).
 * action: 'approve' | 'request_revision'
 * revisionNote: required when action = 'request_revision'
 */
export const clientReviewExport = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { fileId } = req.params;
        const { action, revisionNote } = req.body;
        const userId = req.user!.id;
        const role = req.user!.role;

        if (role !== 'client' && role !== 'owner') {
            res.status(403).json({ error: 'Only clients (or owners) can perform client review' });
            return;
        }
        if (!['approve', 'request_revision'].includes(action)) {
            res.status(400).json({ error: 'action must be approve or request_revision' });
            return;
        }
        if (action === 'request_revision' && !revisionNote?.trim()) {
            res.status(400).json({ error: 'revisionNote is required when requesting a revision' });
            return;
        }

        const file = await prisma.file.findUnique({
            where: { id: fileId },
            include: {
                project: { select: { ownerId: true } },
                order: { select: { id: true, title: true, clientId: true, assignedEditorId: true, projectId: true } },
            },
        });

        if (!file) { res.status(404).json({ error: 'File not found' }); return; }
        if (file.reviewStatus !== 'client_review') {
            res.status(400).json({ error: `File is not in client_review state (current: ${file.reviewStatus})` });
            return;
        }

        const newStatus = action === 'approve' ? 'approved' : 'revision_requested';

        // On approve: promote fileType to 'final'
        const updated = await prisma.file.update({
            where: { id: fileId },
            data: {
                reviewStatus: newStatus,
                fileType: action === 'approve' ? 'final' : file.fileType,
                revisionNote: action === 'request_revision' ? revisionNote.trim() : null,
                version: action === 'request_revision' ? { increment: 1 } : undefined,
            },
        });

        const projectId = file.order?.projectId || file.projectId;
        emitFileUpdate(projectId, 'file:review_updated', { fileId, reviewStatus: newStatus, revisionNote: updated.revisionNote });

        const orderTitle = file.order?.title || 'your order';
        const orderId = file.order?.id;

        if (action === 'approve') {
            // Notify owner and editor
            await createNotification(
                file.project.ownerId,
                'export_client_approved',
                `Client approved the export for order "${orderTitle}"`,
                `/projects/${projectId}`,
                orderId,
            );
            if (file.order?.assignedEditorId) {
                await createNotification(
                    file.order.assignedEditorId,
                    'export_client_approved',
                    `Your export was approved by the client for order "${orderTitle}"`,
                    `/projects/${projectId}`,
                    orderId,
                );
            }
        } else {
            // Notify owner and editor of revision request
            await createNotification(
                file.project.ownerId,
                'revision_requested',
                `Client requested a revision on order "${orderTitle}": "${revisionNote.trim()}"`,
                `/projects/${projectId}`,
                orderId,
            );
            if (file.order?.assignedEditorId) {
                await createNotification(
                    file.order.assignedEditorId,
                    'revision_requested',
                    `Revision requested on order "${orderTitle}": "${revisionNote.trim()}"`,
                    `/projects/${projectId}`,
                    orderId,
                );
            }
        }

        res.json({ message: `Export ${action === 'approve' ? 'approved' : 'revision requested'}`, file: { ...updated, size: updated.size.toString() } });
    } catch (err) { next(err); }
};
