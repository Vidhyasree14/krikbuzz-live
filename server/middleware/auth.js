const AppError = require("../utils/AppError");

function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function createAuthMiddleware(authService) {
  async function authenticate(req, res, next) {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        throw new AppError("Authentication required. Provide a Bearer token.", 401, "UNAUTHORIZED");
      }
      req.user = await authService.verifyToken(token);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  async function optionalAuth(req, res, next) {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    try {
      req.user = await authService.verifyToken(token);
    } catch {
      req.user = null;
    }
    return next();
  }

  function requireRole(...allowedRoles) {
    return (req, res, next) => {
      if (!req.user) {
        return next(new AppError("Authentication required.", 401, "UNAUTHORIZED"));
      }
      if (!allowedRoles.includes(req.user.role)) {
        return next(
          new AppError(
            `Forbidden: requires role ${allowedRoles.join(" or ")}.`,
            403,
            "FORBIDDEN"
          )
        );
      }
      return next();
    };
  }

  return {
    authenticate,
    optionalAuth,
    requireRole,
  };
}

module.exports = createAuthMiddleware;
