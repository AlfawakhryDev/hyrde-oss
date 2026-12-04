import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import type { JSONSchema } from "json-schema-to-ts";

// ── One way to ask Claude for structured data ────────────────────────
// Structured outputs guarantee the reply parses against the schema, so callers
// get typed data instead of stripping code fences off text. If the model
// declines (a safety refusal), the API retries on a fallback model in the same
// call; only when the whole chain refuses do we throw.

export const MODEL = "claude-opus-5-5";

export async function structured<T>(
  system: string,
  user: string,
  schema: Exclude<JSONSchema, boolean> & { type: "object" },
): Promise<T> {
  const res = await new Anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }],
    output_config: { effort: "medium", format: jsonSchemaOutputFormat(schema) },
  });
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (res.stop_reason === "max_tokens") throw new Error("The answer was cut off. Try less input.");
  if (res.parsed_output == null) throw new Error("The model returned no usable answer.");
  return res.parsed_output as T;
}
