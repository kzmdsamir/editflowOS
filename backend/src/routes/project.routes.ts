import { Router } from 'express';
import {
    createProject,
    getProjects,
    getProject,
    updateProject,
    deleteProject,
    incrementRevision,
} from '../controllers/project.controller';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { checkRevisionLimit } from '../middleware/revision.middleware';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/projects - list all projects for current user
router.get('/', getProjects);

// POST /api/projects - create new project (owner/editor only)
router.post('/', requireRole('owner', 'editor'), createProject);

// GET /api/projects/:projectId
router.get('/:projectId', getProject);

// PUT /api/projects/:projectId
router.put('/:projectId', requireRole('owner', 'editor'), updateProject);

// DELETE /api/projects/:projectId
router.delete('/:projectId', requireRole('owner', 'editor'), deleteProject);

// POST /api/projects/:projectId/revision - increment revision count
router.post('/:projectId/revision', requireRole('owner', 'editor'), checkRevisionLimit, incrementRevision);

export default router;
