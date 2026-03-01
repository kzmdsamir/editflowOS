import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { getChatMessages, postChatMessage } from '../controllers/chat.controller';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /projects/:projectId/chat
router.get('/:projectId/chat', getChatMessages);

// POST /projects/:projectId/chat
router.post('/:projectId/chat', postChatMessage);

export default router;
