/**
 * Wallet controller. Reads the request, calls one service function, replies.
 * The rider id always comes from the token, never from the URL.
 */
const walletService = require('../services/wallet.service');

/** GET /api/wallet */
async function getMine(req, res, next) {
  try {
    res.json(await walletService.getWallet(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** GET /api/wallet/transactions */
async function transactions(req, res, next) {
  try {
    res.json(await walletService.listTransactions(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** POST /api/wallet/top-up */
async function topUp(req, res, next) {
  try {
    const { amount, card_last_four } = req.body ?? {};
    res.status(201).json(await walletService.topUp(req.user.id, { amount, card_last_four }));
  } catch (err) {
    next(err);
  }
}

/** GET /api/wallet/unpaid */
async function unpaid(req, res, next) {
  try {
    res.json(await walletService.unpaidRentals(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** POST /api/wallet/pay/:rentalId */
async function pay(req, res, next) {
  try {
    res.json(await walletService.payRental(req.user.id, req.params.rentalId));
  } catch (err) {
    next(err);
  }
}

module.exports = { getMine, transactions, topUp, unpaid, pay };
