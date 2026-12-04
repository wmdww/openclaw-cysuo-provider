# Cysuo Provider for OpenClaw

Cysuo (词元所) provider plugin for OpenClaw — connect to Baidu AI Cloud's
multi-model platform with API key authentication and dynamic model discovery.

This is an independent integration proposal, not an OpenClaw-endorsed or
bundled provider. No npm or ClawHub release has been published.

## Connection

- Provider ID: `cysuo`
- Credential: `CYSUO_API_KEY`
- API base: `https://api.cysuo.com/v1`
- Inference: OpenAI-compatible Chat Completions
- Model discovery: authenticated `GET /v1/models`

Cysuo also supports Anthropic-compatible APIs, but this plugin currently uses
only the OpenAI-compatible transport.

## Build and install locally

Use a Node version supported by your OpenClaw installation.

```bash
npm ci
npm run typecheck
npm test
npm pack
```

Install the generated archive using its absolute path. A separate profile keeps
plugin testing apart from your normal OpenClaw configuration:

```bash
openclaw --profile cysuo-plugin-test plugins install \
  npm-pack:/absolute/path/wmdww-openclaw-cysuo-provider-0.1.0.tgz \
  --force --accept-capabilities

openclaw --profile cysuo-plugin-test plugins inspect cysuo --runtime --json
```

`--force` acknowledges the local, non-ClawHub source and
`--accept-capabilities` accepts the declared provider capability. Review the
package before installing it.

## Configure

After installation, select Cysuo in the provider connection flow and enter your
Cysuo API key. The CLI onboarding choice is also available:

```bash
openclaw --profile cysuo-plugin-test onboard --auth-choice cysuo-api-key
openclaw --profile cysuo-plugin-test models list --all --provider cysuo --refresh
```

Once models are listed, explicitly choose one:

```bash
openclaw --profile cysuo-plugin-test models set cysuo/<model-id>
```

The plugin contains `deepseek-v4-flash` as setup fallback metadata; its presence
does not establish availability for your account. The live listing determines
available models. Model capability fields are mapped when supplied; absent
fields use conservative defaults. Reasoning support alone does not imply
support for the OpenAI `reasoning_effort` parameter.

Price metadata has not been integrated. Zero-valued SDK cost placeholders do
not mean that Cysuo calls are free; use the Cysuo console for pricing and billing.

Never commit credentials. Actual model requests are sent to Cysuo and may incur
charges under your account's service terms.

## Provider branding

The plugin card reads the packaged color `assets/icon.png`. Model pickers use
a separate provider-brand mechanism; OpenClaw 2026.11.5 does not automatically
reuse the plugin-card image and displays a `C` fallback for Cysuo. This is a host
presentation limitation, not a missing image file or an inference problem.

Do not add `models.providers.cysuo.name` or `icon` to OpenClaw 2026.11.5:
that release rejects these fields as invalid configuration. The corresponding
support in newer OpenClaw source must be verified against a compatible published
host before it is used. This plugin does not patch the host's frontend.

The source SVG is included in `assets/logo.svg`. Rebuild the square color PNG
with `npm run build:icon`. Its alpha mask is normalized during rasterization
so the original blue-purple gradient is preserved.

## Verification

```bash
npm test
npm run test:host
```

`test:host` requires an installed `openclaw` executable. Optionally set
`OPENCLAW_BIN` to its absolute path. It creates temporary isolated state, installs
the npm-pack archive into an unmodified official host, and starts a temporary
loopback Gateway and simulated OpenAI-compatible API.

The test checks:

- Package installation and runtime registration
- Availability of `cysuo-api-key`
- Bearer-authenticated live model discovery against the fixture
- Streaming Chat Completions
- A real agent executing the `read` tool and returning its result to the fixture

Temporary Gateway and fixture processes are stopped and temporary state is
removed after the test.

Verified locally against official OpenClaw **2026.11.5**. Hosted Cysuo discovery,
real model responses, and other host versions have not yet been verified.
The SDK adapter uses host-exported JavaScript entrypoints whose TypeScript
declarations are not shipped in this host; typechecking covers the TypeScript
model projection, while the integration test exercises the runtime adapter.

## Publication prerequisites

Before publishing, confirm project licensing and branding redistribution
permissions, validate real Cysuo API behavior, and test the host versions you
intend to support. Package scope must match your authorized ClawHub publisher.

The project currently declares `UNLICENSED` pending a licensing decision.
See `NOTICE` for upstream attribution.

## References

- Product: https://cysuo.com/docs/introduction
- API guide: https://cysuo.com/docs/api-reference/guide
- Terms: https://cysuo.com/docs/useragreement
