const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const AppError = require("../utils/AppError");
const { ROLES } = require("../utils/constants");
const { toPublicUser } = require("../models/schemas");

class AuthService {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  _signToken(user) {
    return jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );
  }

  async verifyToken(token) {
    try {
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await this.userRepository.findById(payload.sub);
      if (!user) {
        throw new AppError("User account no longer exists.", 401, "UNAUTHORIZED");
      }
      return toPublicUser(user);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError("Invalid or expired authentication token.", 401, "UNAUTHORIZED");
    }
  }

  async signup({ name, email, password }) {
    const trimmedName = typeof name === "string" ? name.trim() : "";
    const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const rawPassword = typeof password === "string" ? password : "";

    if (trimmedName.length < 2 || trimmedName.length > 60) {
      throw new AppError("Name must be between 2 and 60 characters.", 400, "VALIDATION_ERROR");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      throw new AppError("Please provide a valid email address.", 400, "VALIDATION_ERROR");
    }
    if (rawPassword.length < 6) {
      throw new AppError("Password must be at least 6 characters long.", 400, "VALIDATION_ERROR");
    }

    const existing = await this.userRepository.findByEmail(trimmedEmail);
    if (existing) {
      throw new AppError("An account with this email already exists.", 409, "EMAIL_EXISTS");
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    // Public signups always receive the `fan` role — never trust client-supplied role.
    const user = await this.userRepository.create({
      name: trimmedName,
      email: trimmedEmail,
      passwordHash,
      role: ROLES.FAN,
    });

    if (!user) {
      throw new AppError("An account with this email already exists.", 409, "EMAIL_EXISTS");
    }

    const token = this._signToken(user);
    return { token, user: toPublicUser(user) };
  }

  async login({ email, password }) {
    const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const rawPassword = typeof password === "string" ? password : "";

    if (!trimmedEmail || !rawPassword) {
      throw new AppError("Email and password are required.", 400, "VALIDATION_ERROR");
    }

    const user = await this.userRepository.findByEmail(trimmedEmail);
    if (!user) {
      throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
    }

    const passwordMatch = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!passwordMatch) {
      throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
    }

    const token = this._signToken(user);
    return { token, user: toPublicUser(user) };
  }

  async getProfile(userId) {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new AppError("User not found.", 404, "NOT_FOUND");
    }
    return toPublicUser(user);
  }
}

module.exports = AuthService;
