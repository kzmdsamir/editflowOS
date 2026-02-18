import multer from 'multer';
import path from 'path';
import fs from 'fs';

const ALLOWED_EXTENSIONS = (process.env.ALLOWED_FILE_TYPES || 'mp4,mov,avi,mkv,webm,jpg,jpeg,png,pdf,zip').split(',');
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE_MB || '500') * 1024 * 1024;

const storage = multer.diskStorage({
    destination: (req, _file, cb) => {
        const { projectId } = req.params;
        const { fileType } = req.body;
        const ownerId = (req as any).user?.id || 'unknown';

        const uploadPath = path.join(
            process.env.STORAGE_PATH || './storage',
            ownerId,
            projectId,
            fileType || 'raw'
        );

        fs.mkdirSync(uploadPath, { recursive: true });
        cb(null, uploadPath);
    },
    filename: (_req, file, cb) => {
        const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const ext = path.extname(file.originalname);
        const base = path.basename(file.originalname, ext).replace(/\s+/g, '_');
        cb(null, `${base}-${uniqueSuffix}${ext}`);
    },
});

const fileFilter = (_req: Express.Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    if (ALLOWED_EXTENSIONS.includes(ext)) {
        cb(null, true);
    } else {
        cb(new Error(`File type .${ext} is not allowed. Allowed types: ${ALLOWED_EXTENSIONS.join(', ')}`));
    }
};

export const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: MAX_FILE_SIZE },
});
