import assert from "node:assert/strict";
import { test } from "node:test";
import { CYSUO_ICON_URL, withCysuoPresentation } from "../dist/presentation.js";

test("adds Cysuo presentation without changing provider routing or credentials", () => {
  const config = {
    models: {
      providers: {
        cysuo: {
          baseUrl: "https://api.cysuo.com/v1",
          apiKey: "fixture",
          api: "openai-completions",
          models: [{ id: "fixture-model" }],
        },
      },
    },
    agents: { defaults: { model: "cysuo/fixture-model" } },
  };
  const result = withCysuoPresentation(config);
  assert.deepEqual(result.models.providers.cysuo, {
    baseUrl: "https://api.cysuo.com/v1",
    apiKey: "fixture",
    api: "openai-completions",
    models: [{ id: "fixture-model" }],
    name: "Cysuo",
    icon: { source: "url", url: CYSUO_ICON_URL },
  });
  assert.deepEqual(result.agents, config.agents);
});

test("preserves user-authored provider name and icon", () => {
  const config = {
    models: {
      providers: {
        cysuo: {
          name: "Custom name",
          icon: { source: "url", url: "https://example.com/custom.png" },
        },
      },
    },
  };
  assert.deepEqual(withCysuoPresentation(config), config);
});
