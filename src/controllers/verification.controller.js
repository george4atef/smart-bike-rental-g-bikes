/**
 * ID verification controller.
 * Rider routes take the id from the token; admin routes take it from the URL.
 */
const verificationService = require('../services/verification.service');

/** POST /api/verifications */
async function submit(req, res, next) {
  try {
    const { national_id_number, full_name, id_photo_url } = req.body ?? {};
    res
      .status(201)
      .json(
        await verificationService.submit(req.user.id, {
          national_id_number,
          full_name,
          id_photo_url,
        }),
      );
  } catch (err) {
    next(err);
  }
}

/** GET /api/verifications/me */
async function mine(req, res, next) {
  try {
    res.json(await verificationService.myAttempts(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** GET /api/verifications/pending - admin */
async function pending(req, res, next) {
  try {
    res.json(await verificationService.pending());
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/verifications/:id - admin */
async function decide(req, res, next) {
  try {
    const { status, failure_reason } = req.body ?? {};
    res.json(await verificationService.decide(req.params.id, { status, failure_reason }));
  } catch (err) {
    next(err);
  }
}

module.exports = { submit, mine, pending, decide };
