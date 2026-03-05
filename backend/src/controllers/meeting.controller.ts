import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import crypto from 'crypto';

// Generate a realistic meeting link
function generateMeetingLink(platform: string): string {
    const uid = crypto.randomBytes(5).toString('hex');
    if (platform === 'zoom') {
        const meetingId = Math.floor(100000000 + Math.random() * 900000000);
        return `https://zoom.us/j/${meetingId}?pwd=${uid}`;
    }
    return `https://meet.google.com/${uid.slice(0, 3)}-${uid.slice(3, 7)}-${uid.slice(7, 10)}`;
}

// POST /projects/:projectId/meetings
export const createMeeting = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;
        const role = req.user!.role;
        const { platform, scheduledAt, notes } = req.body;

        if (role !== 'owner' && role !== 'client') {
            res.status(403).json({ error: 'Only owners and clients can schedule meetings' });
            return;
        }
        if (!platform || !scheduledAt) {
            res.status(400).json({ error: 'platform and scheduledAt are required' });
            return;
        }

        // Verify project access
        const project = await prisma.project.findFirst({
            where: { id: projectId, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
        });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const meeting = await prisma.meeting.create({
            data: {
                projectId,
                createdById: userId,
                platform,
                scheduledAt: new Date(scheduledAt),
                meetingLink: generateMeetingLink(platform),
                notes: notes?.trim() || null,
                status: 'scheduled',
            },
            include: { createdBy: { select: { id: true, name: true, role: true } } },
        });

        res.status(201).json({ message: 'Meeting scheduled', meeting });
    } catch (err) { next(err); }
};

// GET /projects/:projectId/meetings
export const getMeetings = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { projectId } = req.params;
        const userId = req.user!.id;

        const project = await prisma.project.findFirst({
            where: { id: projectId, OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
        });
        if (!project) { res.status(403).json({ error: 'Access denied' }); return; }

        const meetings = await prisma.meeting.findMany({
            where: { projectId },
            include: { createdBy: { select: { id: true, name: true, role: true } } },
            orderBy: { scheduledAt: 'asc' },
        });

        res.json({ meetings });
    } catch (err) { next(err); }
};

// GET /meetings/all — all meetings the user has access to (across projects)
export const getAllMeetings = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const userId = req.user!.id;
        const role = req.user!.role;

        // Get all projects user is part of
        const whereClause = role === 'owner'
            ? { ownerId: userId }
            : { members: { some: { userId } } };

        const projects = await prisma.project.findMany({
            where: whereClause,
            select: { id: true },
        });
        const projectIds = projects.map(p => p.id);

        const meetings = await prisma.meeting.findMany({
            where: { projectId: { in: projectIds } },
            include: {
                createdBy: { select: { id: true, name: true, role: true } },
                project: { select: { id: true, name: true } },
            },
            orderBy: { scheduledAt: 'desc' },
        });

        res.json({ meetings });
    } catch (err) { next(err); }
};

// PATCH /projects/:projectId/meetings/:meetingId
export const updateMeetingStatus = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { meetingId } = req.params;
        const { status } = req.body;
        const role = req.user!.role;

        if (role !== 'owner') { res.status(403).json({ error: 'Only owners can update meeting status' }); return; }

        const meeting = await prisma.meeting.update({
            where: { id: meetingId },
            data: { status },
        });
        res.json({ message: 'Meeting updated', meeting });
    } catch (err) { next(err); }
};
