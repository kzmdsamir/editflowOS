import { Router } from 'express';
import {
    createProject,
    getProjects,
    getProject,
    updateProject,
    deleteProject,
    incrementRevision,
    assignEditor,
    removeEditor,
    shareClient,
    removeClient,
    submitRevision,
    updateOwnerApproval,
} from '../controllers/project.controller';
import { authenticate, requireRole, authorizeProject } from '../middleware/auth.middleware';
import { checkRevisionLimit } from '../middleware/revision.middleware';

const router = Router();

// All routes require authentication
router.use(authenticate);

// GET /api/projects - list all projects for current user
router.get('/', getProjects);

// POST /api/projects - create new project (owner only)
router.post('/', requireRole('owner'), createProject);

// GET /api/projects/:projectId
router.get('/:projectId', authorizeProject, getProject);

// PUT /api/projects/:projectId
router.put('/:projectId', authorizeProject, requireRole('owner', 'editor'), updateProject);

// DELETE /api/projects/:projectId
router.delete('/:projectId', authorizeProject, requireRole('owner'), deleteProject);

// POST /api/projects/:projectId/revision - increment revision count
router.post('/:projectId/revision', authorizeProject, requireRole('owner', 'editor'), checkRevisionLimit, incrementRevision);

// POST /api/projects/:projectId/submit-revision - submit feedback and publish drafts
router.post('/:projectId/submit-revision', authorizeProject, requireRole('owner', 'client'), checkRevisionLimit, submitRevision);

// PATCH /api/projects/:projectId/owner-approval - owner toggles review gate
router.patch('/:projectId/owner-approval', authorizeProject, requireRole('owner'), updateOwnerApproval);

// Assignment routes
router.post('/:projectId/assign-editor', authorizeProject, requireRole('owner'), assignEditor);
router.delete('/:projectId/remove-editor/:userId', authorizeProject, requireRole('owner'), removeEditor);
router.post('/:projectId/share-client', authorizeProject, requireRole('owner'), shareClient);
router.delete('/:projectId/remove-client/:userId', authorizeProject, requireRole('owner'), removeClient);

export default router;
