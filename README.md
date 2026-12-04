# Cysuo (OpenClaw plugin)

Cysuo (词元所) is an open, trusted model service platform operated by Baidu AI
Cloud. It brings multiple models and suppliers together through a unified API
and API-key management, with model comparison, transparent pricing, supplier
and resource credibility ratings, blockchain traceability, usage statistics,
and billing.

This plugin adds the OpenClaw connection layer: API-key setup for provider
`cysuo` and live model discovery through authenticated `GET /v1/models`.
Cysuo's marketplace, comparison, credibility, and billing features remain on
the Cysuo platform.

## Install

```bash
openclaw plugins install @wmdww/openclaw-cysuo-provider
openclaw gateway restart
```

## Authenticate

API key:

```bash
openclaw setup --wizard --auth-choice cysuo-api-key
```

## Select a model

```bash
openclaw models list --all --provider cysuo --refresh
openclaw models set cysuo/<model-id>
```

## Notes

- The OpenAI-compatible endpoint is `https://api.cysuo.com/v1`.
- Available models depend on the account associated with your Cysuo API key.
- Requests may incur charges under Cysuo's service terms.

See https://cysuo.com/docs/introduction for Cysuo product and API documentation.
