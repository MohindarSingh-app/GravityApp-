const { Router } = require('express');
const payments = require('../../services/energy_service/customer/service-payment.service');
const { asyncHandler } = require('../../utils/energy_service/asyncHandler');

const router = Router();

router.post('/', asyncHandler(async (req, res) => {
  const result = await payments.processWebhook(req.body, req.get('x-razorpay-signature'));
  res.status(200).json({ success: true, data: result });
}));

module.exports = router;
