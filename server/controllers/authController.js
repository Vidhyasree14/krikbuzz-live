const { asyncHandler } = require("../middleware/errorHandler");

function createAuthController(authService) {
  return {
    signup: asyncHandler(async (req, res) => {
      const { name, email, password } = req.body || {};
      const result = await authService.signup({ name, email, password });
      res.status(201).json(result);
    }),

    login: asyncHandler(async (req, res) => {
      const { email, password } = req.body || {};
      const result = await authService.login({ email, password });
      res.status(200).json(result);
    }),

    me: asyncHandler(async (req, res) => {
      const user = await authService.getProfile(req.user.id);
      res.status(200).json({ user });
    }),
  };
}

module.exports = createAuthController;
