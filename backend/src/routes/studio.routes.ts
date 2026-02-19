import { Router } from 'express';
import { getStudioMembers, getStudioProjects } from '../controllers/studio.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

// Apply authentication to all studio routes
router.use(authenticate);

router.get('/members', getStudioMembers);
router.get('/projects', getStudioProjects);

export default router;
