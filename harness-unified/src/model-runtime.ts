import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { InMemoryCredentialStore } from "@earendil-works/pi-ai";

/** Pinned catalog supplement: no refresh, inference, OAuth or user-global model configuration. */
export async function createModelRuntime() {
  const runtime = await ModelRuntime.create({ allowModelNetwork: false, modelsPath: null, credentials: new InMemoryCredentialStore() });
  runtime.registerProvider("openai", {
    baseUrl: "https://api.openai.com/v1", api: "openai-responses",
    models: [...runtime.getModels("openai").filter(model => model.id !== "gpt-6.1-terra"), { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", api: "openai-responses", input: ["text", "image"], reasoning: true,
      thinkingLevelMap: { off: "none", minimal: "low", low: "low", medium: "medium", high: "high", xhigh: "xhigh" },
      contextWindow: 1_050_000, maxTokens: 8192,
      cost: { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25,
        tiers: [{ inputTokensAbove: 272000, input: 2, output: 7.5, cacheRead: 0.10, cacheWrite: 2.5 }] },
    }],
  });
  runtime.registerProvider("openrouter", { models: runtime.getModels("openrouter").map(model => model.id === "z-ai/glm-5.3" ? { ...model, cost: { input: 0.0699, output: 1.4, cacheRead: 0.0689, cacheWrite: 0 } } : model) });
  return runtime;
}
