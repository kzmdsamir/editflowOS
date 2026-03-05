import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Handle BigInt serialization
(BigInt.prototype as any).toJSON = function () {
    return this.toString();
};

// Load env
dotenv.config();

// Route imports
import authRoutes from './routes/auth.routes';
import projectRoutes from './routes/project.routes';
import fileRoutes from './routes/file.routes';
import commentRoutes from './routes/comment.routes';
import paymentRoutes from './routes/payment.routes';
import studioRoutes from './routes/studio.routes';
import chatRoutes from './routes/chat.routes';
import meetingRoutes from './routes/meeting.routes';
import orderRoutes from './routes/order.routes';
import notificationRoutes from './routes/notification.routes';
import { initSocket } from './socket';

const app = express();
const httpServer = http.createServer(app);
const PORT = process.env.PORT || 5000;

// Initialize Socket.IO
initSocket(httpServer);

// Ensure storage directory exists
const storagePath = process.env.STORAGE_PATH || './storage';
if (!fs.existsSync(storagePath)) {
    fs.mkdirSync(storagePath, { recursive: true });
}

// Middleware
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static file serving for uploads
app.use('/storage', express.static(path.resolve(storagePath)));

// Health check
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', app: 'EditFlow OS API', version: '1.0.0' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/projects', chatRoutes);
app.use('/api/projects', meetingRoutes);
app.use('/api/projects', orderRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/studio', studioRoutes);
app.use('/api/notifications', notificationRoutes);

// 404 handler
app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[ERROR]', err.message);
    res.status(500).json({ error: err.message || 'Internal server error' });
});

httpServer.listen(PORT, () => {
    console.log(`🚀 EditFlow OS API running on http://localhost:${PORT}`);
    console.log(`⚡ Socket.IO ready`);
});

export default app;
