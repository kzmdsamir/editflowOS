import { Router } from 'express';
import { getStudioMembers, getStudioProjects, inviteMember, acceptInvite, assignMemberToProject } from '../controllers/studio.controller';
import { authenticate, authenticateOptional } from '../middleware/auth.middleware';

const router = Router();

// Public accept route (frontend will handle auth)
router.post('/accept-invite/:token', authenticateOptional, acceptInvite);

// Apply authentication to other studio routes
router.use(authenticate);

router.get('/members', getStudioMembers);
router.post('/invite', inviteMember);
router.get('/projects', getStudioProjects);
router.post('/assign-member', assignMemberToProject);

export default router;
