import { Server as HttpServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import prisma from './lib/prisma';

let io: SocketServer;

export function initSocket(httpServer: HttpServer): SocketServer {
    io = new SocketServer(httpServer, {
        cors: {
            origin: process.env.FRONTEND_URL || 'http://localhost:3000',
            methods: ['GET', 'POST'],
            credentials: true,
        },
    });

    // JWT authentication middleware for Socket.IO
    io.use(async (socket, next) => {
        const token = socket.handshake.auth?.token || socket.handshake.query?.token;
        if (!token) {
            return next(new Error('Authentication required'));
        }
        try {
            const decoded = jwt.verify(token as string, process.env.JWT_SECRET!) as { userId: string };
            const user = await prisma.user.findUnique({
                where: { id: decoded.userId },
                select: { id: true, name: true, role: true, studioId: true },
            });
            if (!user) return next(new Error('User not found'));
            (socket as any).user = user;
            next();
        } catch {
            next(new Error('Invalid token'));
        }
    });

    io.on('connection', (socket) => {
        const user = (socket as any).user;
        console.log(`[Socket] Connected: ${user.name} (${user.role})`);

        // ── Personal notification room ────────────────────────────────────
        // Topbar emits this immediately on connect so notification:new reaches user
        socket.on('join:user', (userId: string) => {
            if (userId === user.id) {
                socket.join(`user:${userId}`);
                console.log(`[Socket] ${user.name} joined personal room user:${userId}`);
            }
        });

        // Client joins a project room to receive project-scoped events
        socket.on('join:project', (projectId: string) => {
            socket.join(`project:${projectId}`);
            socket.to(`project:${projectId}`).emit('presence:online', {
                userId: user.id,
                name: user.name,
                role: user.role,
            });
            console.log(`[Socket] ${user.name} joined project room: ${projectId}`);
        });

        // Real-time chat message
        socket.on('message:send', async (data: { projectId: string; text: string }) => {
            if (!data.projectId || !data.text?.trim()) return;
            if (user.role !== 'client' && user.role !== 'owner') return;

            try {
                // Persist to DB
                const message = await prisma.chatMessage.create({
                    data: {
                        projectId: data.projectId,
                        userId: user.id,
                        text: data.text.trim(),
                    },
                    include: {
                        user: { select: { id: true, name: true, role: true } },
                    },
                });

                // Broadcast to everyone in the project room (including sender for confirmation)
                io.to(`project:${data.projectId}`).emit('message:receive', message);
            } catch (err) {
                console.error('[Socket] Chat persist error:', err);
                socket.emit('message:error', { error: 'Failed to send message' });
            }
        });

        // Revision requested notification
        socket.on('revision:requested', (data: { projectId: string }) => {
            socket.to(`project:${data.projectId}`).emit('revision:requested', {
                from: { id: user.id, name: user.name, role: user.role },
                projectId: data.projectId,
            });
        });

        // Project approved event
        socket.on('project:approved', (data: { projectId: string }) => {
            socket.to(`project:${data.projectId}`).emit('project:approved', {
                from: { id: user.id, name: user.name, role: user.role },
                projectId: data.projectId,
            });
        });

        // Order created event
        socket.on('order:created', (data: { projectId: string; order: unknown }) => {
            socket.to(`project:${data.projectId}`).emit('order:created', data);
        });

        // Meeting scheduled event
        socket.on('meeting:scheduled', (data: { projectId: string; meeting: unknown }) => {
            socket.to(`project:${data.projectId}`).emit('meeting:scheduled', data);
        });

        socket.on('disconnect', () => {
            console.log(`[Socket] Disconnected: ${user.name}`);
            // Notify rooms about offline status
            socket.rooms.forEach((room) => {
                if (room.startsWith('project:')) {
                    socket.to(room).emit('presence:offline', { userId: user.id });
                }
            });
        });
    });

    return io;
}

export function getIO(): SocketServer {
    if (!io) throw new Error('Socket.IO not initialized');
    return io;
}
