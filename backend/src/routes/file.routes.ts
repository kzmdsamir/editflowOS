import { Router } from 'express';
import {
    uploadFile,
    getFiles,
    downloadFile,
    deleteFile,
    streamFile,
    updateFile,
    getFinalReviewFiles,
    ownerReviewExport,
    clientReviewExport,
} from '../controllers/file.controller';
import { authenticate } from '../middleware/auth.middleware';
import { checkStorageLimit } from '../middleware/revision.middleware';
import { upload } from '../config/multer.config';

const router = Router();

router.use(authenticate);

// ─── Specific named routes FIRST (before parameterized routes) ───

// GET /api/files/download/:fileId - download a file (legacy route)
router.get('/download/:fileId', downloadFile);

// POST /api/files/:projectId/upload - upload a file
router.post('/:projectId/upload', checkStorageLimit, upload.single('file'), uploadFile);

// GET /api/files/:projectId/final-review - get editor's exported/final files for review panel
router.get('/:projectId/final-review', getFinalReviewFiles);

// GET /api/files/:projectId - list all files for a project
router.get('/:projectId', getFiles);

// ─── File-level operations by fileId ───

// GET /api/files/:fileId/download - download a file
router.get('/:fileId/download', downloadFile);

// GET /api/files/:fileId/stream - stream a video file (supports range requests)
router.get('/:fileId/stream', streamFile);

// PATCH /api/files/:fileId/owner-review - owner approves export for client or requests changes
router.patch('/:fileId/owner-review', ownerReviewExport);

// PATCH /api/files/:fileId/client-review - client approves or requests revision (with note)
router.patch('/:fileId/client-review', clientReviewExport);

// PATCH /api/files/:fileId - edit file notes/description (uploader or owner)
router.patch('/:fileId', updateFile);

// DELETE /api/files/:fileId - delete a file (uploader or owner only)
router.delete('/:fileId', deleteFile);

export default router;
