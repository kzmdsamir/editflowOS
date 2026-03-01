import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { createOrder, getOrders, updateOrder } from '../controllers/order.controller';

const router = Router();
router.use(authenticate);

router.get('/:projectId/orders', getOrders);
router.post('/:projectId/orders', createOrder);
router.patch('/:projectId/orders/:orderId', updateOrder);

export default router;
