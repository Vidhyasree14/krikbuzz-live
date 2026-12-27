const express = require("express");

function createAuthRoutes(authController, authMiddleware) {
  const router = express.Router();
  router.post("/signup", authController.signup);
  router.post("/login", authController.login);
  router.get("/me", authMiddleware.authenticate, authController.me);
  return router;
}

module.exports = createAuthRoutes;
