import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { createOrder, getOrders, updateOrder, acceptOrder, declineOrder } from '../controllers/order.controller';

const router = Router();
router.use(authenticate);

router.get('/:projectId/orders', getOrders);
router.post('/:projectId/orders', createOrder);
router.patch('/:projectId/orders/:orderId', updateOrder);
router.post('/:projectId/orders/:orderId/accept', acceptOrder);
router.post('/:projectId/orders/:orderId/decline', declineOrder);

export default router;
