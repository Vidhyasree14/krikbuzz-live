const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { ROLES } = require("../utils/constants");
const env = require("../config/env");

function toPlainUser(doc) {
  if (!doc) return null;
  return {
    id: doc.id,
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role,
    createdAt: doc.createdAt,
  };
}

/**
 * MongoDB-backed user repository using Mongoose.
 */
class UserRepository {
  async seedDefaults() {
    const defaults = [
      {
        id: "user-admin-demo",
        name: "Match Referee",
        email: env.demoSeed.adminEmail.toLowerCase().trim(),
        password: env.demoSeed.adminPassword,
        role: ROLES.ADMIN,
      },
      {
        id: "user-fan-demo",
        name: "Arjun Sharma",
        email: env.demoSeed.fanEmail.toLowerCase().trim(),
        password: env.demoSeed.fanPassword,
        role: ROLES.FAN,
      },
    ];

    for (const seed of defaults) {
      const existing = await User.findOne({ email: seed.email }).lean();
      if (existing) continue;

      const passwordHash = await bcrypt.hash(seed.password, 10);
      await User.updateOne(
        { email: seed.email },
        {
          $setOnInsert: {
            id: seed.id,
            name: seed.name,
            email: seed.email,
            passwordHash,
            role: seed.role,
            createdAt: new Date().toISOString(),
          },
        },
        { upsert: true }
      );
    }
  }

  async findByEmail(email) {
    if (!email) return null;
    const normalized = String(email).toLowerCase().trim();
    const doc = await User.findOne({ email: normalized }).lean();
    return toPlainUser(doc);
  }

  async findById(id) {
    if (!id) return null;
    const doc = await User.findOne({ id: String(id) }).lean();
    return toPlainUser(doc);
  }

  async create({ id, name, email, passwordHash, role = ROLES.FAN }) {
    const normalizedEmail = String(email).toLowerCase().trim();
    try {
      const doc = await User.create({
        id: id || `user-${crypto.randomUUID()}`,
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
        role,
        createdAt: new Date().toISOString(),
      });
      return toPlainUser(doc.toObject());
    } catch (err) {
      // Mongo duplicate key (unique email or id)
      if (err && err.code === 11000) {
        return null;
      }
      throw err;
    }
  }

  async list() {
    const docs = await User.find().sort({ createdAt: 1 }).lean();
    return docs.map(toPlainUser);
  }

  async deleteByEmail(email) {
    if (!email) return;
    await User.deleteOne({ email: String(email).toLowerCase().trim() });
  }
}

module.exports = UserRepository;
