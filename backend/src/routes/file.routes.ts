import { Router } from 'express';
import {
    uploadFile,
    getFiles,
    downloadFile,
    deleteFile,
    streamFile,
} from '../controllers/file.controller';
import { authenticate } from '../middleware/auth.middleware';
import { checkStorageLimit } from '../middleware/revision.middleware';
import { upload } from '../config/multer.config';

const router = Router();

router.use(authenticate);

// GET /api/files/:projectId - list files for a project
router.get('/:projectId', getFiles);

// POST /api/files/:projectId/upload - upload a file
router.post('/:projectId/upload', checkStorageLimit, upload.single('file'), uploadFile);

// GET /api/files/download/:fileId - download a file (legacy)
router.get('/download/:fileId', downloadFile);

// GET /api/files/:fileId/download - download a file
router.get('/:fileId/download', downloadFile);

// GET /api/files/:fileId/stream - stream a video file (range requests)
router.get('/:fileId/stream', streamFile);

// DELETE /api/files/:fileId - delete a file
router.delete('/:fileId', deleteFile);

export default router;
