const env = require("../config/env");

// Rule-based moderation catches obvious abuse, slurs, harassment, threats, and spam
// instantaneously without spending external AI quota.
const BLOCKED_PATTERNS = [
  { pattern: /\b(idiot|moron|stupid|dumbass|loser|trash|scumbag)\b/i, category: "harassment" },
  { pattern: /\b(fuck|fucking|shit|bullshit|bitch|asshole|bastard|dickhead|cunt|slut|whore)\b/i, category: "profanity" },
  { pattern: /\b(kill yourself|kys|i will kill you|die in a fire|murder you)\b/i, category: "threat" },
  { pattern: /\b(match\s*fixer|cheating\s*pig|scammer\s*idiot|go back to your country)\b/i, category: "hate_or_abuse" },
  { pattern: /\b(chutiya|madarchod|behenchod|bhosdike|harami|kamina)\b/i, category: "profanity" },
];

class ModerationService {
  constructor(options = {}) {
    this.provider = String(options.provider ?? env.moderation.provider ?? "fallback").toLowerCase();
    this.openaiApiKey = options.openaiApiKey ?? env.moderation.openaiApiKey;
    this.aiProvider = options.aiProvider || null;
    this.fetchImpl = options.fetchImpl || global.fetch;
  }

  async checkMessage(text) {
    const cleanText = String(text || "").trim();

    // 1. Always run fast deterministic rules first (instant block, zero API quota spent).
    const ruleResult = this._moderateWithRules(cleanText);
    if (!ruleResult.allowed) {
      return ruleResult;
    }

    // 2. Optional Gemini-based contextual moderation (fails safely back to rule result).
    if (
      this.provider === "gemini" &&
      this.aiProvider &&
      typeof this.aiProvider.isGeminiActive === "function" &&
      this.aiProvider.isGeminiActive()
    ) {
      try {
        const result = await this._moderateWithGemini(cleanText);
        if (result) return result;
      } catch (err) {
        console.warn("[ModerationService] Gemini moderation unavailable, falling back:", err.message);
      }
    }

    // 3. Optional OpenAI moderation adapter (kept intact).
    if (this.provider === "openai" && this.openaiApiKey) {
      try {
        const result = await this._moderateWithOpenAI(cleanText);
        if (result) return result;
      } catch (err) {
        console.warn("[ModerationService] OpenAI moderation unavailable, falling back:", err.message);
      }
    }

    return ruleResult;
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

  async _moderateWithGemini(text) {
    const systemPrompt =
      'You are a strict chat safety classifier for a live cricket fan chat. Classify the user message and respond ONLY with a JSON object matching {"flagged": boolean, "category": string|null, "reason": string|null}. Flag harassment, hate speech, profanity, slurs, threats, personal attacks, or spam. Allow normal enthusiastic sports banter (e.g. "what a shot", "bad bowling", "come on team").';

    const result = await this.aiProvider.generateText({
      systemPrompt,
      userPrompt: `MESSAGE: ${JSON.stringify(text)}`,
      maxTokens: 90,
      temperature: 0,
      responseMimeType: "application/json",
    });

    if (!result || !result.text) return null;

    let parsed;
    try {
      parsed = JSON.parse(result.text);
    } catch {
      console.warn("[ModerationService] Gemini returned non-JSON moderation output; using fallback.");
      return null;
    }

    if (typeof parsed.flagged !== "boolean") {
      return null;
    }

    if (parsed.flagged) {
      const category = typeof parsed.category === "string" && parsed.category.trim()
        ? parsed.category.trim()
        : "policy_violation";
      const reason =
        typeof parsed.reason === "string" && parsed.reason.trim()
          ? parsed.reason.trim()
          : `Message blocked by AI moderation (${category}). Please keep fan chat respectful.`;
      return {
        allowed: false,
        flagged: true,
        category,
        reason,
        provider: `gemini-moderation`,
      };
    }

    return {
      allowed: true,
      flagged: false,
      category: null,
      reason: null,
      provider: "gemini-moderation",
    };
  }

  async _moderateWithOpenAI(text) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.ai.timeoutMs);

    try {
      const response = await this.fetchImpl("https://api.openai.com/v1/moderations", {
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
