export const CYSUO_PROVIDER_ID = "cysuo";
export const CYSUO_BASE_URL = "https://api.cysuo.com/v1";
export const CYSUO_DEFAULT_MODEL_ID = "deepseek-v4-flash";
export const CYSUO_DEFAULT_MODEL_REF = `${CYSUO_PROVIDER_ID}/${CYSUO_DEFAULT_MODEL_ID}`;

export type CysuoModel = {
  id: string;
  name: string;
  reasoning: boolean;
  input: ("text" | "image")[];
  contextWindow: number;
  maxTokens: number;
  cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
};

const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_MAX_TOKENS = 8_192;
// Zero is the host's unknown-price placeholder, not a claim that Cysuo is free.
const UNKNOWN_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
}

export function getStaticCysuoModelCatalog(): CysuoModel[] {
  return [{
    id: CYSUO_DEFAULT_MODEL_ID,
    name: "DeepSeek V4 Flash",
    reasoning: true,
    input: ["text"],
    contextWindow: DEFAULT_CONTEXT_WINDOW,
    maxTokens: DEFAULT_MAX_TOKENS,
    cost: { ...UNKNOWN_COST },
  }];
}

/** Project account-scoped /models rows without assuming capabilities from IDs. */
export function projectCysuoModels(rows: readonly unknown[]): CysuoModel[] {
  const models: CysuoModel[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const value = record(row);
    if (!value || typeof value.id !== "string") {
      continue;
    }
    const id = value.id.trim();
    if (!id || seen.has(id)) {
      continue;
    }
    const capabilities = record(value.capabilities);
    const modalities = Array.isArray(value.input_modalities) ? value.input_modalities : [];
    const reasoning = value.supports_reasoning === true ||
      capabilities?.reasoning === true || capabilities?.thinking === true;
    const vision = value.supports_vision === true ||
      capabilities?.vision === true || modalities.includes("image");
    models.push({
      id,
      name: typeof value.name === "string" && value.name.trim() ? value.name.trim() : id,
      reasoning,
      input: vision ? ["text", "image"] : ["text"],
      contextWindow: positiveInteger(value.context_window) ??
        positiveInteger(value.context_length) ?? DEFAULT_CONTEXT_WINDOW,
      maxTokens: positiveInteger(value.max_output_tokens) ??
        positiveInteger(value.max_completion_tokens) ?? DEFAULT_MAX_TOKENS,
      cost: { ...UNKNOWN_COST },
    });
    seen.add(id);
  }
  return models;
}
