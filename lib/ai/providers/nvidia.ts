import { defineProvider } from "@/lib/ai/providers/base";
import { openAiCompatibleGenerate } from "@/lib/ai/providers/openai-compatible";
import { registerProvider } from "@/lib/ai/registry-store";
import type { ProviderRequest, ProviderResult } from "@/lib/ai/types";

/**
 * NVIDIA NIM provider — NVIDIA's hosted inference endpoints are
 * OpenAI-compatible, so this is the shared transport with nothing added.
 *
 * Kept as its own file rather than a config entry alone so it has a place to
 * grow: NIM exposes provider-specific extras (guided decoding, NVCF function
 * routing) that would live here if ever needed.
 */
async function generate(request: ProviderRequest): Promise<ProviderResult> {
  return openAiCompatibleGenerate("nvidia", request);
}

export const nvidiaProvider = defineProvider({ id: "nvidia", generate });

registerProvider(nvidiaProvider);
