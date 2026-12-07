const adminService = require('../services/admin.service');

async function listPricingRules(req, res, next) {
  try {
    res.json(await adminService.listPricingRules());
  } catch (err) {
    next(err);
  }
}

async function createPricingRule(req, res, next) {
  try {
    res.status(201).json(await adminService.createPricingRule(req.body, req.user.id));
  } catch (err) {
    next(err);
  }
}

async function listPromotions(req, res, next) {
  try {
    res.json(await adminService.listPromotions());
  } catch (err) {
    next(err);
  }
}

async function createPromotion(req, res, next) {
  try {
    res.status(201).json(await adminService.createPromotion(req.body));
  } catch (err) {
    next(err);
  }
}

async function setPromotionStatus(req, res, next) {
  try {
    res.json(await adminService.setPromotionStatus(req.params.promotionId, req.body.is_active));
  } catch (err) {
    next(err);
  }
}

async function attachPromotionLevel(req, res, next) {
  try {
    res.status(201).json(await adminService.attachPromotionLevel(
      req.params.promotionId,
      req.params.membershipLevelId,
    ));
  } catch (err) {
    next(err);
  }
}

async function detachPromotionLevel(req, res, next) {
  try {
    res.json(await adminService.detachPromotionLevel(
      req.params.promotionId,
      req.params.membershipLevelId,
    ));
  } catch (err) {
    next(err);
  }
}

async function listMembershipLevels(req, res, next) {
  try {
    res.json(await adminService.listMembershipLevels());
  } catch (err) {
    next(err);
  }
}

async function editMembershipLevel(req, res, next) {
  try {
    res.json(await adminService.editMembershipLevel(
      req.params.membershipLevelId,
      req.body,
    ));
  } catch (err) {
    next(err);
  }
}

async function listRiderMembershipCheck(req, res, next) {
  try {
    res.json(await adminService.listRiderMembershipCheck());
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPricingRules,
  createPricingRule,
  listPromotions,
  createPromotion,
  setPromotionStatus,
  attachPromotionLevel,
  detachPromotionLevel,
  listMembershipLevels,
  editMembershipLevel,
  listRiderMembershipCheck,
};
