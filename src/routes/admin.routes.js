const router = require('express').Router();
const ctrl = require('../controllers/admin.controller');
const reportCtrl = require('../controllers/report.controller');
const { authenticate, authorize } = require('../middleware/auth');

// Everything in this router is admin-only.
router.use(authenticate, authorize('admin'));

// GET /stats belongs to the damage-reports branch, which also brings
// controllers/report.controller.js. Adding the route before that file exists
// made this require fail and stopped the whole API from starting, so it is
// re-added there, in the same change that brings the controller:
//
//   const reportCtrl = require('../controllers/report.controller');
//   router.get('/stats', reportCtrl.fleetStats);

router.get('/stats', reportCtrl.fleetStats);
router.get('/pricing-rules', ctrl.listPricingRules);
router.post('/pricing-rules', ctrl.createPricingRule);

router.get('/promotions', ctrl.listPromotions);
router.post('/promotions', ctrl.createPromotion);
router.patch('/promotions/:promotionId/status', ctrl.setPromotionStatus);
router.post('/promotions/:promotionId/levels/:membershipLevelId', ctrl.attachPromotionLevel);
router.delete('/promotions/:promotionId/levels/:membershipLevelId', ctrl.detachPromotionLevel);

router.get('/membership-levels', ctrl.listMembershipLevels);
router.patch('/membership-levels/:membershipLevelId', ctrl.editMembershipLevel);

router.get('/membership-levels/rider-check', ctrl.listRiderMembershipCheck);

module.exports = router;
