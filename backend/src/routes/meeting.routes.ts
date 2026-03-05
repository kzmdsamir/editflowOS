import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { createMeeting, getMeetings, updateMeetingStatus, getAllMeetings } from '../controllers/meeting.controller';

const router = Router();
router.use(authenticate);

router.get('/all', getAllMeetings); // Cross-project meetings for the Meetings page
router.get('/:projectId/meetings', getMeetings);
router.post('/:projectId/meetings', createMeeting);
router.patch('/:projectId/meetings/:meetingId', updateMeetingStatus);

export default router;
