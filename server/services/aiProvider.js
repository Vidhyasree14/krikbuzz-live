const env = require("../config/env");

/**
 * Modular AI provider abstraction.
 * Supports Google Gemini (`generateContent`), OpenAI Chat Completions, or
 * transparent deterministic fallback mode when no API key is configured.
 *
 * Security:
 * - Gemini API key is passed via `x-goog-api-key` header (never in URL query string).
 * - Error messages never echo API keys or Authorization headers.
 * - Fallback outputs are always marked `isFallback: true`.
 */
class AIProvider {
  constructor(options = {}) {
    this.provider = String(options.provider ?? env.ai.provider ?? "fallback").toLowerCase();
    this.openaiApiKey = options.openaiApiKey ?? env.ai.openaiApiKey;
    this.openaiModel = options.openaiModel ?? env.ai.openaiModel;
    this.geminiApiKey = String(options.geminiApiKey ?? env.ai.geminiApiKey ?? "").trim();
    this.geminiModel = String(options.geminiModel ?? env.ai.geminiModel ?? "gemini-flash-latest").trim();
    this.timeoutMs = options.timeoutMs ?? env.ai.timeoutMs;
    this.cooldownMs = options.cooldownMs ?? env.ai.cooldownMs ?? 30000;
    this.fetchImpl = options.fetchImpl || global.fetch;
    this._cooldownUntil = 0;
  }

  getActiveProviderName() {
    if (this.provider === "openai" && this.openaiApiKey) return `openai:${this.openaiModel}`;
    if (this.provider === "gemini" && this.geminiApiKey) return `gemini:${this.geminiModel}`;
    return "deterministic-fallback";
  }

  hasLiveAI() {
    return (
      (this.provider === "openai" && Boolean(this.openaiApiKey)) ||
      (this.provider === "gemini" && Boolean(this.geminiApiKey))
    );
  }

  isGeminiActive() {
    return this.provider === "gemini" && Boolean(this.geminiApiKey);
  }

  isInCooldown() {
    return Date.now() < this._cooldownUntil;
  }

  getStatus() {
    return {
      provider: this.getActiveProviderName(),
      configured: this.hasLiveAI(),
      inCooldown: this.isInCooldown(),
    };
  }

  async generateText({
    systemPrompt,
    userPrompt,
    maxTokens = 160,
    temperature = 0.2,
    responseMimeType = null,
  }) {
    if (this.isInCooldown()) {
      const waitSec = Math.ceil((this._cooldownUntil - Date.now()) / 1000);
      throw new Error(`AI provider cooling down after rate limit (${waitSec}s remaining)`);
    }

    if (this.provider === "openai" && this.openaiApiKey) {
      const text = await this._callOpenAI({
        systemPrompt,
        userPrompt,
        maxTokens,
        temperature,
        responseMimeType,
      });
      return { text, provider: `openai:${this.openaiModel}`, isFallback: false };
    }

    if (this.provider === "gemini" && this.geminiApiKey) {
      const text = await this._callGemini({
        systemPrompt,
        userPrompt,
        maxTokens,
        temperature,
        responseMimeType,
      });
      return { text, provider: `gemini:${this.geminiModel}`, isFallback: false };
    }

    return null;
  }

  _enterCooldown(retryAfterMs) {
    const duration =
      Number.isFinite(retryAfterMs) && retryAfterMs > 0 ? retryAfterMs : this.cooldownMs;
    this._cooldownUntil = Date.now() + Math.min(duration, 5 * 60 * 1000);
  }

  async _callOpenAI({ systemPrompt, userPrompt, maxTokens, temperature, responseMimeType }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const body = {
        model: this.openaiModel,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      };
      if (responseMimeType === "application/json") {
        body.response_format = { type: "json_object" };
      }

      const response = await this.fetchImpl("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.openaiApiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (response.status === 429) {
        this._enterCooldown();
        throw new Error("OpenAI rate limit exceeded (HTTP 429)");
      }
      if (!response.ok) {
        throw new Error(`OpenAI HTTP ${response.status}`);
      }

      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error("OpenAI returned empty response");
      return text;
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error(`OpenAI request timed out after ${this.timeoutMs}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async _callGemini({ systemPrompt, userPrompt, maxTokens, temperature, responseMimeType }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        this.geminiModel
      )}:generateContent`;

      const generationConfig = {
        temperature,
        maxOutputTokens: maxTokens,
      };
      if (responseMimeType) {
        generationConfig.responseMimeType = responseMimeType;
      }

      const payload = {
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig,
      };
      if (systemPrompt) {
        payload.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      const response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.geminiApiKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (response.status === 429) {
        const retryHeader = Number(response.headers?.get?.("retry-after"));
        this._enterCooldown(
          Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader * 1000 : this.cooldownMs
        );
        throw new Error("Gemini rate limit / quota exceeded (HTTP 429)");
      }

      if (response.status === 401 || response.status === 403) {
        throw new Error(`Gemini authentication or permission error (HTTP ${response.status})`);
      }

      if (response.status === 404) {
        throw new Error(`Gemini model '${this.geminiModel}' not found (HTTP 404)`);
      }

      if (!response.ok) {
        throw new Error(`Gemini HTTP ${response.status}`);
      }

      const data = await response.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts
            .filter((part) => part && typeof part.text === "string" && !part.thought)
            .map((part) => part.text)
            .join("")
            .trim()
        : "";

      if (!text) {
        const finishReason = data?.candidates?.[0]?.finishReason;
        throw new Error(
          finishReason
            ? `Gemini returned empty response (${finishReason})`
            : "Gemini returned empty response"
        );
      }

      return text;
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error(`Gemini request timed out after ${this.timeoutMs}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = AIProvider;
