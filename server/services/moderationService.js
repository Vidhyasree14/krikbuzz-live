const env = require("../config/env");

// Rule-based fallback moderation list covering abuse, slurs, harassment, and threats.
// Designed to stay modular so an external AI moderation API can be enabled via env.
const BLOCKED_PATTERNS = [
  { pattern: /\b(idiot|moron|stupid|dumbass|loser|trash|scumbag)\b/i, category: "harassment" },
  { pattern: /\b(fuck|fucking|shit|bullshit|bitch|asshole|bastard|dickhead|cunt|slut|whore)\b/i, category: "profanity" },
  { pattern: /\b(kill yourself|kys|i will kill you|die in a fire|murder you)\b/i, category: "threat" },
  { pattern: /\b(match\s*fixer|cheating\s*pig|scammer\s*idiot|go back to your country)\b/i, category: "hate_or_abuse" },
  { pattern: /\b(chutiya|madarchod|behenchod|bhosdike|harami|kamina)\b/i, category: "profanity" },
];

class ModerationService {
  constructor(options = {}) {
    this.provider = options.provider || env.moderation.provider;
    this.openaiApiKey = options.openaiApiKey || env.moderation.openaiApiKey;
  }

  async checkMessage(text) {
    const cleanText = String(text || "").trim();

    if (this.provider === "openai" && this.openaiApiKey) {
      try {
        const result = await this._moderateWithOpenAI(cleanText);
        if (result) return result;
      } catch (err) {
        console.warn("[ModerationService] External provider failed, falling back:", err.message);
      }
    }

    return this._moderateWithRules(cleanText);
  }

  _moderateWithRules(text) {
    for (const rule of BLOCKED_PATTERNS) {
      if (rule.pattern.test(text)) {
        return {
          allowed: false,
          flagged: true,
          category: rule.category,
          reason: `Message blocked by moderation (${rule.category}). Please keep fan chat respectful.`,
          provider: "rule-based-fallback",
        };
      }
    }

    // Excessive shouting / spam check (20+ repeated identical characters)
    if (/(.)\1{19,}/.test(text)) {
      return {
        allowed: false,
        flagged: true,
        category: "spam",
        reason: "Message blocked by moderation (spam pattern detected).",
        provider: "rule-based-fallback",
      };
    }

    return {
      allowed: true,
      flagged: false,
      category: null,
      reason: null,
      provider: "rule-based-fallback",
    };
  }

  async _moderateWithOpenAI(text) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.ai.timeoutMs);

    try {
      const response = await fetch("https://api.openai.com/v1/moderations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: "omni-moderation-latest",
          input: text,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`OpenAI moderation HTTP ${response.status}`);
      }

      const data = await response.json();
      const first = data?.results?.[0];
      if (!first) return null;

      if (first.flagged) {
        const flaggedCategories = Object.entries(first.categories || {})
          .filter(([, value]) => Boolean(value))
          .map(([key]) => key);
        const category = flaggedCategories[0] || "policy_violation";
        return {
          allowed: false,
          flagged: true,
          category,
          reason: `Message blocked by AI moderation (${category}). Please keep fan chat respectful.`,
          provider: "openai-moderation",
        };
      }

      return {
        allowed: true,
        flagged: false,
        category: null,
        reason: null,
        provider: "openai-moderation",
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = ModerationService;
