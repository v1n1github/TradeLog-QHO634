const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'tradelog_jwt_secret_change_in_production';

/**
 * authenticate — verifies JWT token from Authorization header.
 * Attaches decoded user payload to req.user.
 */
function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7)
    : null;

  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please log in.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, username, email, role }
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ success: false, error: 'Invalid token. Please log in.' });
  }
}

/**
 * requireAdmin — must be used AFTER authenticate.
 * Blocks non-admin users with 403.
 */
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      success: false,
      error: 'Access denied. Admin privileges required.',
    });
  }
  next();
}

/**
 * requireOwnerOrAdmin — user can only access their own resource,
 * unless they are admin. Expects req.params.userId or a userId
 * extracted from the resource.
 */
function requireOwnerOrAdmin(resourceUserIdGetter) {
  return (req, res, next) => {
    const resourceUserId = resourceUserIdGetter(req);
    if (req.user.role === 'admin' || req.user.id === resourceUserId) {
      return next();
    }
    return res.status(403).json({
      success: false,
      error: 'Access denied. You can only access your own data.',
    });
  };
}

module.exports = { authenticate, requireAdmin, requireOwnerOrAdmin, JWT_SECRET };
