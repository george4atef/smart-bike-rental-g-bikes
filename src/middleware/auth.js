/**
 * Authentication and authorization middleware.
 *
 * authenticate answers "who are you?" by verifying the JWT the client sent.
 * authorize answers "are you allowed?" by checking the role inside it.
 *
 * Doing this once here, rather than in each controller, is what makes every
 * protected route impossible to reach without a valid token.
 */
const jwt = require('jsonwebtoken');

/**
 * Verify the Bearer token and attach the user to the request.
 * Responds 401 when the header is missing, malformed, or the token is
 * invalid or expired.
 */
function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing token' });
  }

  try {
    // Throws if the signature is wrong or the token has expired.
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Allow the request only if the authenticated user holds one of these roles.
 * Always placed after authenticate, which is what sets req.user.
 *
 * Usage: router.post('/', authenticate, authorize('admin'), ctrl.create);
 */
const authorize =
  (...roles) =>
  (req, res, next) => {
    // authenticate sets req.user. If a route ever lists authorize without it,
    // fail closed with a 401 rather than throwing on undefined and returning
    // a 500 that looks like a server fault.
    if (!req.user) {
      return res.status(401).json({ error: 'Missing token' });
    }

    return roles.includes(req.user.role)
      ? next()
      : res.status(403).json({ error: 'Forbidden: insufficient role' });
  };

module.exports = { authenticate, authorize };
