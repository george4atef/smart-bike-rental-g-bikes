/**
 * Authentication for hardware, not people.
 *
 * A bike's smart lock and GPS unit have no account and no password, so they
 * cannot send a JWT. Instead each device is flashed with the shared secret
 * in DEVICE_KEY and sends it in the x-device-key header.
 *
 * The comparison runs over fixed-length SHA-256 digests with timingSafeEqual
 * so that a wrong key never fails faster or slower depending on how many
 * characters were right.
 */
const crypto = require('crypto');

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest();

function deviceAuth(req, res, next) {
  const provided = req.headers['x-device-key'];
  const expected = process.env.DEVICE_KEY;

  if (!provided) {
    return res.status(401).json({ error: 'Missing device key' });
  }

  if (!crypto.timingSafeEqual(sha256(provided), sha256(expected))) {
    return res.status(401).json({ error: 'Invalid device key' });
  }

  // Marks the caller as a device, so a controller can tell it from a rider.
  req.device = true;
  return next();
}

module.exports = deviceAuth;
