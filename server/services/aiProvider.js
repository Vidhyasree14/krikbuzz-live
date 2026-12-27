const env = require("../config/env");

/**
 * Modular AI provider abstraction.
 * Supports OpenAI Chat Completions, Gemini generateContent, or transparent
 * deterministic fallback mode when no API key is configured.
 *
 * IMPORTANT: Fallback outputs are always marked `isFallback: true` and never
 * presented as LLM-generated content.
 */
class AIProvider {
  constructor(options = {}) {
    this.provider = (options.provider || env.ai.provider || "fallback").toLowerCase();
    this.openaiApiKey = options.openaiApiKey || env.ai.openaiApiKey;
    this.openaiModel = options.openaiModel || env.ai.openaiModel;
    this.geminiApiKey = options.geminiApiKey || env.ai.geminiApiKey;
    this.geminiModel = options.geminiModel || env.ai.geminiModel;
    this.timeoutMs = options.timeoutMs || env.ai.timeoutMs;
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

  async generateText({ systemPrompt, userPrompt, maxTokens = 160, temperature = 0.2 }) {
    if (this.provider === "openai" && this.openaiApiKey) {
      const text = await this._callOpenAI({ systemPrompt, userPrompt, maxTokens, temperature });
      return { text, provider: `openai:${this.openaiModel}`, isFallback: false };
    }

    if (this.provider === "gemini" && this.geminiApiKey) {
      const text = await this._callGemini({ systemPrompt, userPrompt, maxTokens, temperature });
      return { text, provider: `gemini:${this.geminiModel}`, isFallback: false };
    }

    return null;
  }

  async _callOpenAI({ systemPrompt, userPrompt, maxTokens, temperature }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: this.openaiModel,
          temperature,
          max_tokens: maxTokens,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`OpenAI HTTP ${response.status}`);
      }

      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error("OpenAI returned empty response");
      return text;
    } finally {
      clearTimeout(timer);
    }
  }

  async _callGemini({ systemPrompt, userPrompt, maxTokens, temperature }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        this.geminiModel
      )}:generateContent?key=${encodeURIComponent(this.geminiApiKey)}`;

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Gemini HTTP ${response.status}`);
      }

      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error("Gemini returned empty response");
      return text;
    } finally {
      clearTimeout(timer);
    }
  }
}

module.exports = AIProvider;
