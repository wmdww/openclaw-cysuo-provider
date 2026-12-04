import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { getStaticCysuoModelCatalog, projectCysuoModels } from "../dist/provider-models.js";

test("setup fallback matches the manifest", async () => {
  const manifest = JSON.parse(await readFile(new URL("../openclaw.plugin.json", import.meta.url)));
  const [model] = getStaticCysuoModelCatalog();
  assert.equal(model.id, manifest.modelCatalog.providers.cysuo.models[0].id);
  assert.equal(manifest.modelCatalog.providers.cysuo.baseUrl, "https://api.cysuo.com/v1");
  assert.equal(manifest.modelCatalog.discovery.cysuo, "runtime");
});

test("projects standard IDs without assuming vision or reasoning support", () => {
  const [model] = projectCysuoModels([{ id: " gpt-5 " }]);
  assert.equal(model.id, "gpt-5");
  assert.equal(model.reasoning, false);
  assert.deepEqual(model.input, ["text"]);
  assert.equal(model.contextWindow, 128000);
  assert.equal(model.maxTokens, 8192);
});

test("reads explicit capability and token metadata", () => {
  const [model] = projectCysuoModels([{
    id: "vision-model",
    name: "Vision Model",
    supports_vision: true,
    supports_reasoning: true,
    context_window: 200000,
    max_output_tokens: 32000,
  }]);
  assert.deepEqual(model.input, ["text", "image"]);
  assert.equal(model.reasoning, true);
  assert.equal(model.contextWindow, 200000);
  assert.equal(model.maxTokens, 32000);
  assert.equal("compat" in model, false, "reasoning alone must not imply reasoning_effort support");
});

test("supports capability and token aliases", () => {
  const [model] = projectCysuoModels([{
    id: "alias",
    capabilities: { thinking: true },
    input_modalities: ["image", "text"],
    context_length: 100000,
    max_completion_tokens: 4096,
  }]);
  assert.equal(model.reasoning, true);
  assert.deepEqual(model.input, ["text", "image"]);
  assert.equal(model.contextWindow, 100000);
  assert.equal(model.maxTokens, 4096);
});

test("skips malformed and duplicate rows", () => {
  assert.deepEqual(projectCysuoModels([
    null, undefined, [], 3, {}, { id: "" }, { id: " " },
    { id: "test" }, { id: "test" }, { id: 42 },
  ]).map(model => model.id), ["test"]);
});

test("falls back on invalid token limits", () => {
  const [model] = projectCysuoModels([{
    id: "test", context_window: -1, max_output_tokens: Infinity,
  }]);
  assert.equal(model.contextWindow, 128000);
  assert.equal(model.maxTokens, 8192);
});

test("successful empty listing remains empty", () => {
  assert.deepEqual(projectCysuoModels([]), []);
});
