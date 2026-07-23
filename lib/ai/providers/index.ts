/**
 * Provider bootstrap.
 *
 * Importing this module runs each provider's self-registration side effect.
 * The gateway imports it once, so any code path that reaches the gateway has
 * a fully populated registry.
 *
 * Side-effect imports are safe here: package.json declares no `sideEffects`
 * field, so bundlers conservatively keep these modules. The named re-exports
 * below additionally give every provider a real reference, which removes any
 * dependence on that assumption.
 *
 * To add a provider: create lib/ai/providers/<name>.ts (call
 * `registerProvider` at module scope), add its entry to lib/ai/config.ts,
 * and add one line here. Nothing else in the codebase changes.
 */
export { groqProvider } from "@/lib/ai/providers/groq";
export { geminiProvider } from "@/lib/ai/providers/gemini";
export { openRouterProvider } from "@/lib/ai/providers/openrouter";
export { nvidiaProvider } from "@/lib/ai/providers/nvidia";
