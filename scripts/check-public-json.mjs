// Checks the public test-agent files for shape and for private JWK parameters.
//
//   node scripts/check-public-json.mjs
//   node scripts/check-public-json.mjs --pair <agent.json> <jwks.json>
//   node scripts/check-public-json.mjs --normalize <base-url>

import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const PRIVATE_PARAMS = new Set(["d", "p", "q", "dp", "dq", "qi", "oth", "k"]);

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function readJson(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    fail(`Could not read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    fail(`${path} is not JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function walk(value, path, file) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, file));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (PRIVATE_PARAMS.has(key)) {
      fail(
        `${file}: private JWK parameter ${JSON.stringify(key)} at ${path || "$"}. This file is not safe to publish.`,
      );
    }
    walk(child, path ? `${path}.${key}` : key, file);
  }
}

function assertHttpsUrl(value, label, file) {
  if (typeof value !== "string") fail(`${file}: ${label} must be a string.`);
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(`${file}: ${label} is not a URL.`);
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    fail(`${file}: ${label} must be an HTTPS URL with no user info, query, or fragment.`);
  }
  return url;
}

function assertPair(agentPath, jwksPath) {
  const agent = readJson(agentPath);
  const jwks = readJson(jwksPath);
  walk(agent, "", agentPath);
  walk(jwks, "", jwksPath);

  if (!agent || typeof agent !== "object" || Array.isArray(agent)) {
    fail(`${agentPath}: agent metadata must be a JSON object.`);
  }
  const clientUrl = assertHttpsUrl(agent.client_id, "client_id", agentPath);
  if (!clientUrl.pathname.endsWith("/poppy-test/agent.json")) {
    fail(`${agentPath}: client_id must end with /poppy-test/agent.json.`);
  }
  const base = agent.client_id.slice(0, -"/agent.json".length);
  if (agent.client_name !== "Poppy validator (test)") {
    fail(`${agentPath}: client_name must be "Poppy validator (test)".`);
  }
  assertHttpsUrl(agent.jwks_uri, "jwks_uri", agentPath);
  if (agent.jwks_uri !== `${base}/jwks.json`) {
    fail(`${agentPath}: jwks_uri must be ${base}/jwks.json.`);
  }
  if (
    !Array.isArray(agent.redirect_uris) ||
    agent.redirect_uris.length !== 1 ||
    agent.redirect_uris[0] !== `${base}/callback`
  ) {
    fail(`${agentPath}: redirect_uris must be ["${base}/callback"].`);
  }
  if (agent.token_endpoint_auth_method !== "private_key_jwt") {
    fail(`${agentPath}: token_endpoint_auth_method must be private_key_jwt.`);
  }

  if (!jwks || typeof jwks !== "object" || Array.isArray(jwks) || !Array.isArray(jwks.keys)) {
    fail(`${jwksPath}: jwks.json must be an object with a keys array.`);
  }
  for (const key of jwks.keys) {
    if (!key || typeof key !== "object") fail(`${jwksPath}: each entry in keys must be an object.`);
    if (key.kty === "EC") {
      if (key.crv !== "P-256" || key.alg !== "ES256") {
        fail(`${jwksPath}: an EC key must be P-256 with alg ES256.`);
      }
      if (typeof key.x !== "string" || typeof key.y !== "string" || !key.x || !key.y) {
        fail(`${jwksPath}: the EC key needs public x and y.`);
      }
    } else if (key.kty === "RSA") {
      if (key.alg !== "PS384") fail(`${jwksPath}: an RSA key must use alg PS384.`);
      if (typeof key.n !== "string" || typeof key.e !== "string" || !key.n || !key.e) {
        fail(`${jwksPath}: the RSA key needs public n and e.`);
      }
    } else {
      fail(`${jwksPath}: only EC and RSA public keys can be hosted.`);
    }
    if (key.use !== "sig") fail(`${jwksPath}: key ${key.kid ?? key.kty} must have use "sig".`);
    if (typeof key.kid !== "string" || key.kid.length === 0) {
      fail(`${jwksPath}: each hosted key needs a kid.`);
    }
  }
  const hasEc = jwks.keys.some((key) => key.kty === "EC" && key.crv === "P-256" && key.alg === "ES256");
  const hasRsa = jwks.keys.some((key) => key.kty === "RSA" && key.alg === "PS384");
  if (!hasEc) fail(`${jwksPath}: missing an EC P-256 key with alg ES256.`);
  if (!hasRsa) fail(`${jwksPath}: missing an RSA key with alg PS384.`);
}

function normalizeBaseUrl(raw) {
  if (typeof raw !== "string" || raw.length === 0) {
    fail(
      "base URL is required. Example: https://your-project.vercel.app/poppy-test",
      2,
    );
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(
      `base URL must be a full URL, such as https://your-project.vercel.app/poppy-test (got ${JSON.stringify(raw)}).`,
      2,
    );
  }
  if (url.protocol !== "https:") {
    fail("base URL must be HTTPS. Companies fetch agent.json and jwks.json over HTTPS.", 2);
  }
  if (url.username || url.password) fail("base URL must not include a username or password.", 2);
  if (url.search || url.hash) fail("base URL cannot have a query or a fragment.", 2);
  const path = url.pathname.replace(/\/+$/, "");
  if (path !== "/poppy-test") {
    fail(
      `base URL path must be /poppy-test (got ${JSON.stringify(path || "/")}). Example: https://your-project.vercel.app/poppy-test`,
      2,
    );
  }
  process.stdout.write(`${url.origin}/poppy-test\n`);
}

function walkPublic(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch (error) {
    fail(`Could not read ${dir}: ${error instanceof Error ? error.message : String(error)}`);
  }
  for (const name of names) {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) fail(`${path} is a symlink. public/ must contain real files.`);
    if (stat.isDirectory()) {
      walkPublic(path);
      continue;
    }
    if (/^private.*\.jwk$/i.test(basename(path)) || basename(path) === "config.json") {
      fail(`${path} is private material and must not be deployed.`);
    }
    if (name.endsWith(".json")) walk(readJson(path), "", path);
  }
}

function assertRepo() {
  const root = resolve("public");
  walkPublic(root);
  let index;
  try {
    index = readFileSync(join(root, "index.html"), "utf8");
  } catch (error) {
    fail(`Could not read public/index.html: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!index.includes("ok")) fail("public/index.html must contain ok.");
  assertPair(join(root, "poppy-test", "agent.json"), join(root, "poppy-test", "jwks.json"));

  const vercel = readJson("vercel.json");
  if (vercel.framework !== null) fail("vercel.json framework must be null.");
  if (vercel.buildCommand !== "") fail('vercel.json buildCommand must be "" so the build is skipped.');
  if (vercel.installCommand !== "") fail('vercel.json installCommand must be "" so install is skipped.');
  if (vercel.outputDirectory !== "public") fail('vercel.json outputDirectory must be "public".');
  if (vercel.cleanUrls !== false) fail("vercel.json cleanUrls must be false.");
  if (vercel.trailingSlash !== false) fail("vercel.json trailingSlash must be false.");
  const rules = Array.isArray(vercel.headers) ? vercel.headers : [];
  const rule = rules.find(
    (item) =>
      item &&
      typeof item.source === "string" &&
      item.source.includes("poppy-test") &&
      item.source.includes("json"),
  );
  if (!rule) fail("vercel.json needs a header rule for /poppy-test/*.json.");
  const headers = new Map(
    (rule.headers ?? []).map((header) => [String(header.key).toLowerCase(), header.value]),
  );
  if (headers.get("access-control-allow-origin") !== "*") {
    fail("vercel.json must set Access-Control-Allow-Origin to * on /poppy-test/*.json.");
  }
  const type = String(headers.get("content-type") ?? "");
  if (!type.toLowerCase().includes("application/json")) {
    fail("vercel.json must set Content-Type application/json on /poppy-test/*.json.");
  }
  const cache = String(headers.get("cache-control") ?? "");
  if (!cache.includes("must-revalidate")) {
    fail("vercel.json must set Cache-Control with must-revalidate on /poppy-test/*.json.");
  }
}

const [mode, ...rest] = process.argv.slice(2);
if (!mode) {
  assertRepo();
} else if (mode === "--pair") {
  if (rest.length !== 2) fail("Usage: check-public-json.mjs --pair <agent.json> <jwks.json>", 2);
  assertPair(rest[0], rest[1]);
} else if (mode === "--normalize") {
  if (rest.length !== 1) fail("Usage: check-public-json.mjs --normalize <base-url>", 2);
  normalizeBaseUrl(rest[0]);
} else {
  fail(`Unknown argument ${mode}`, 2);
}
