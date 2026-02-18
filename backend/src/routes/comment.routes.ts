import { Router } from 'express';
import {
    addComment,
    getComments,
    resolveComment,
    deleteComment,
} from '../controllers/comment.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

// GET /api/comments/:projectId
router.get('/:projectId', getComments);

// POST /api/comments/:projectId
router.post('/:projectId', addComment);

// PATCH /api/comments/:commentId/resolve
router.patch('/:commentId/resolve', resolveComment);

// DELETE /api/comments/:commentId
router.delete('/:commentId', deleteComment);

export default router;
