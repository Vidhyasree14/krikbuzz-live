const AppError = require("../utils/AppError");

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, "ROUTE_NOT_FOUND"));
}

function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || "INTERNAL_ERROR";

  if (statusCode >= 500) {
    console.error("[API Error]", err);
  }

  const payload = {
    error: err.message || "An unexpected server error occurred.",
    code,
  };

  if (err.details !== undefined) {
    payload.details = err.details;
  }

  if (res.headersSent) {
    return next(err);
  }

  return res.status(statusCode).json(payload);
}

module.exports = {
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
