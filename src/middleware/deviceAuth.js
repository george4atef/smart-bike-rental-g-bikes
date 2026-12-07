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

  // Without this, an unset DEVICE_KEY would be hashed as the string
  // "undefined", and any caller sending x-device-key: undefined would pass.
  // A missing secret must close the door, not open it.
  if (!expected) {
    console.error('DEVICE_KEY is not set: refusing all device requests.');
    return res.status(503).json({ error: 'Device authentication is not configured' });
  }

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
