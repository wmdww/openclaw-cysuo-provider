import { defineSingleProviderPluginEntry } from "openclaw/plugin-sdk/provider-entry";
import { createProviderConnectionPresetAppliers } from "openclaw/plugin-sdk/provider-onboard";
import manifest from "../openclaw.plugin.json" with { type: "json" };
import {
  CYSUO_BASE_URL,
  CYSUO_DEFAULT_MODEL_REF,
  getStaticCysuoModelCatalog,
  projectCysuoModels,
} from "./provider-models.js";
import { withCysuoPresentation } from "./presentation.js";

// These runtime SDK entrypoints are exported by OpenClaw 2026.11.5.
// Their declaration files are not shipped; integration tests exercise the
// actual host rather than adding local declarations for private SDK types.
const { applyConfig } = createProviderConnectionPresetAppliers({
  primaryModelRef: CYSUO_DEFAULT_MODEL_REF,
  resolveParams: () => ({
    providerId: "cysuo",
    api: "openai-completions",
    baseUrl: CYSUO_BASE_URL,
    catalogModels: getStaticCysuoModelCatalog,
  }),
});

const applyCysuoConfig = (config) => withCysuoPresentation(applyConfig(config));

export default defineSingleProviderPluginEntry({
  id: "cysuo",
  name: "Cysuo",
  description: "Cysuo model provider for OpenClaw",
  manifest,
  provider: {
    label: "Cysuo",
    docsPath: "https://cysuo.com/docs/introduction",
    manifestAuth: {
      defaultModel: CYSUO_DEFAULT_MODEL_REF,
      applyConfig: applyCysuoConfig,
    },
    catalog: {
      allowExplicitBaseUrl: true,
      discoveryMode: "strict",
      liveModelDiscovery: {
        endpointPath: "models",
        projectRows: projectCysuoModels,
      },
    },
  },
});
