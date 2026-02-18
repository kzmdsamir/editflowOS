import { Router } from 'express';
import {
    createPayment,
    updatePaymentStatus,
    checkPaymentBeforeDownload,
    getPayment,
} from '../controllers/payment.controller';
import { authenticate, requireRole } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

// GET /api/payments/:projectId - get payment info
router.get('/:projectId', getPayment);

// POST /api/payments/:projectId - create payment record
router.post('/:projectId', requireRole('owner', 'editor'), createPayment);

// PATCH /api/payments/:projectId/status - update payment status
router.patch('/:projectId/status', requireRole('owner', 'editor'), updatePaymentStatus);

// GET /api/payments/:projectId/check - check before download
router.get('/:projectId/check', checkPaymentBeforeDownload);

export default router;
