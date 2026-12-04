import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

// Uses a real, installed OpenClaw host and a controlled HTTP fixture.
// It does not validate the hosted Cysuo API or spend model credits.
const cli = process.env.OPENCLAW_BIN || "openclaw";
const profile = `cysuo-package-proof-${randomUUID().slice(0, 8)}`;
const root = await mkdtemp(path.join(tmpdir(), "cysuo-package-proof-"));
const state = path.join(root, "state");
const workspace = path.join(root, "workspace");
const modelId = "cysuo-package-fixture";
const marker = "CYSUO_TOOL_READ_MARKER";
const answer = "CYSUO_STREAM_TOOL_OK";
const key = "local-fixture-credential";
const requests = [];
let gateway;
let gatewayLog = "";

await mkdir(workspace, { recursive: true });
await mkdir(state, { recursive: true });
await writeFile(path.join(workspace, "proof.txt"), marker);

const env = {
  ...process.env,
  OPENCLAW_STATE_DIR: state,
  OPENCLAW_CONFIG_PATH: path.join(state, "openclaw.json"),
  CYSUO_API_KEY: key,
  OPENCLAW_GATEWAY_TOKEN: randomUUID(),
};

function run(args, timeout = 60_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(cli, ["--profile", profile, ...args], { env });
    let stdout = "", stderr = "";
    child.stdout.on("data", b => { stdout += b; });
    child.stderr.on("data", b => { stderr += b; });
    const timer = setTimeout(() => child.kill("SIGTERM"), timeout);
    child.on("error", reject);
    child.on("exit", code => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`OpenClaw ${args[0]} exited ${code}\n${stdout}\n${stderr}`));
    });
  });
}

const fixture = createServer(async (req, res) => {
  try {
    assert.equal(req.headers.authorization, `Bearer ${key}`);
    if (req.method === "GET" && req.url === "/v1/models") {
      requests.push({ kind: "models" });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ object: "list", data: [{
        id: modelId, object: "model", supports_vision: false,
        context_window: 128000, max_output_tokens: 8192,
      }] }));
      return;
    }
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/v1/chat/completions");
    let raw = "";
    for await (const part of req) raw += part;
    const body = JSON.parse(raw);
    requests.push({ kind: "chat", body });
    assert.equal(body.model, modelId);
    assert.equal(body.stream, true);
    const hasToolResult = body.messages.some(m => m.role === "tool");
    const readTool = body.tools?.find(t => t.function?.name === "read");
    const chunks = [];
    const chunk = (delta, finish_reason = null) => ({
      id: "chatcmpl-cysuo-fixture", object: "chat.completion.chunk",
      created: Math.floor(Date.now() / 1000), model: modelId,
      choices: [{ index: 0, delta, finish_reason }],
    });
    chunks.push(chunk({ role: "assistant" }));
    if (!hasToolResult) {
      assert.ok(readTool, "real agent must advertise the read tool");
      chunks.push(chunk({ tool_calls: [{
        index: 0, id: "call_cysuo_proof", type: "function",
        function: {
          name: "read",
          arguments: JSON.stringify({
            [readTool.function.parameters?.properties?.path ? "path" : "file_path"]:
              path.join(workspace, "proof.txt"),
          }),
        },
      }] }));
      chunks.push(chunk({}, "tool_calls"));
    } else {
      assert.ok(JSON.stringify(body.messages).includes(marker),
        `tool result must reach provider: ${JSON.stringify(body.messages.filter(m => m.role === "tool"))}`);
      chunks.push(chunk({ content: "CYSUO_STREAM_" }));
      chunks.push(chunk({ content: "TOOL_OK" }));
      chunks.push(chunk({}, "stop"));
    }
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    for (const item of chunks) {
      res.write(`data: ${JSON.stringify(item)}\n\n`);
      await delay(10);
    }
    res.end("data: [DONE]\n\n");
  } catch (error) {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: error.message } }));
  }
});

try {
  await new Promise(resolve => fixture.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${fixture.address().port}/v1`;
  // Allocate an unused gateway port without terminating any existing service.
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));

  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url)));
  const archive = path.resolve(`${pkg.name.replace("@", "").replace("/", "-")}-${pkg.version}.tgz`);
  await run(["plugins", "install", `npm-pack:${archive}`, "--force", "--accept-capabilities"]);
  const inspection = JSON.parse(await run(["plugins", "inspect", "cysuo", "--runtime", "--json"]));
  assert.equal(inspection.plugin.status, "loaded");
  assert.deepEqual(inspection.plugin.providerIds, ["cysuo"]);
  assert.ok((await run(["onboard", "--help"])).includes("cysuo-api-key"));

  const config = JSON.parse(await readFile(env.OPENCLAW_CONFIG_PATH));
  config.gateway = { mode: "local", port, bind: "loopback",
    auth: { mode: "token", token: env.OPENCLAW_GATEWAY_TOKEN } };
  config.models = { providers: { cysuo: {
    baseUrl, apiKey: key, api: "openai-completions", models: [],
    name: "Cysuo",
    icon: { source: "file", path: path.join(inspection.plugin.rootDir, "assets", "icon.png") },
  } } };
  config.agents = { defaults: {
    workspace, model: { primary: `cysuo/${modelId}` }, thinkingDefault: "off",
  } };
  config.tools = { allow: ["read"] };
  await writeFile(env.OPENCLAW_CONFIG_PATH, JSON.stringify(config, null, 2));

  gateway = spawn(cli, ["--profile", profile, "gateway", "run",
    "--port", String(port), "--bind", "loopback"], { env });
  gateway.stdout.on("data", b => { gatewayLog += b; });
  gateway.stderr.on("data", b => { gatewayLog += b; });
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (gateway.exitCode !== null) throw new Error(`Gateway exited:\n${gatewayLog}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(500);
  }
  assert.ok(ready, `Gateway did not start:\n${gatewayLog}`);
  for (let attempt = 0; attempt < 60 && !gatewayLog.includes("[gateway] ready"); attempt++) {
    await delay(500);
  }
  assert.ok(gatewayLog.includes("[gateway] ready"), "Gateway control plane must be ready");
  const plugins = await run(["plugins", "inspect", "cysuo", "--runtime", "--json"]);
  const authStatus = await run(["models", "status", "--json"]);
  const listing = JSON.parse(await run(["models", "list", "--all",
    "--provider", "cysuo", "--refresh", "--json"]));
  assert.ok(JSON.stringify(listing).includes(`cysuo/${modelId}`),
    `Unexpected listing: ${JSON.stringify(listing)}; requests: ${requests.map(r => r.kind)}\n` +
    `Plugin: ${plugins.slice(0, 2500)}\nStatus: ${authStatus.slice(0, 5000)}`);
  assert.ok(requests.some(r => r.kind === "models"));
  const presentation = JSON.parse(await run(["gateway", "call", "models.list",
    "--params", JSON.stringify({ provider: "cysuo", view: "all", includeDetails: true }),
    "--json"]));
  const wire = JSON.stringify(presentation);
  const iconRoute = wire.match(/\/__openclaw__\/provider-icon\/cysuo\?v=[a-f0-9]+/)?.[0];
  assert.ok(iconRoute, "provider presentation must supply a model-picker icon route");
  const iconResponse = await fetch(`http://127.0.0.1:${port}${iconRoute}`, {
    headers: { Authorization: `Bearer ${env.OPENCLAW_GATEWAY_TOKEN}` },
  });
  assert.equal(iconResponse.status, 200);
  assert.equal(iconResponse.headers.get("content-type"), "image/png");
  const iconBytes = Buffer.from(await iconResponse.arrayBuffer());
  assert.equal(iconBytes.subarray(1, 4).toString(), "PNG");
  const result = await run(["agent", "--agent", "main", "--message",
    "Read proof.txt and report the result.", "--thinking", "off", "--json", "--timeout", "45"]);
  assert.ok(result.includes(answer), `Agent did not produce fixture answer:\n${result}`);
  const chats = requests.filter(r => r.kind === "chat");
  assert.ok(chats.length >= 2);
  assert.ok(chats.some(r => r.body.messages.some(m => m.role === "tool")));
  console.log(JSON.stringify({
    host: (await run(["--version"])).trim(),
    package: `${pkg.name}@${pkg.version}`,
    installation: "npm-pack, no OpenClaw fork",
    pluginRuntime: "loaded",
    authChoice: "cysuo-api-key",
    modelDiscovery: "authenticated fixture passed",
    streaming: "passed",
    realAgentToolExecution: "read tool passed",
    providerIcon: "provider presentation and authenticated PNG route passed",
    hostedCysuoApi: "not tested",
  }, null, 2));
} catch (error) {
  console.error(error.message);
  if (gatewayLog) console.error(gatewayLog.split("\n").filter(l =>
    /cysuo|catalog|error|fail|denied|unauth|ready/i.test(l) && !l.includes("startup phase")
  ).join("\n").slice(-8000));
  process.exitCode = 1;
} finally {
  if (gateway && gateway.exitCode === null) {
    gateway.kill("SIGTERM");
    await Promise.race([
      new Promise(resolve => gateway.once("exit", resolve)),
      delay(10_000),
    ]);
    if (gateway.exitCode === null) {
      gateway.kill("SIGKILL");
      await new Promise(resolve => gateway.once("exit", resolve));
    }
  }
  fixture.closeAllConnections();
  await new Promise(resolve => fixture.close(resolve));
  await rm(root, { recursive: true, force: true });
}
