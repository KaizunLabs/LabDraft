import { defineProvider } from "@/lib/ai/providers/base";
import { openAiCompatibleGenerate } from "@/lib/ai/providers/openai-compatible";
import { registerProvider } from "@/lib/ai/registry-store";
import { SITE_NAME, SITE_URL } from "@/lib/site-config";
import type { ProviderRequest, ProviderResult } from "@/lib/ai/types";

/**
 * OpenRouter provider — an aggregator exposing many models behind one
 * OpenAI-compatible endpoint, so it needs no transport code of its own.
 *
 * The two extra headers are OpenRouter's attribution convention: they
 * identify the calling app on their dashboards and are required for some
 * free-tier models. Both are public values already published by the site.
 */
async function generate(request: ProviderRequest): Promise<ProviderResult> {
  return openAiCompatibleGenerate("openrouter", request, {
    extraHeaders: {
      "HTTP-Referer": SITE_URL,
      "X-Title": SITE_NAME
    },
    // Keep OpenRouter pinned to the explicitly selected :free route. A free
    // endpoint being unavailable must fail back to LabDraft, not make the
    // aggregator choose a billable provider route behind the application.
    extraBody: { provider: { allow_fallbacks: false } }
  });
}

export const openRouterProvider = defineProvider({ id: "openrouter", generate });

registerProvider(openRouterProvider);
