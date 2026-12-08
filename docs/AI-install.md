# Host the Poppy validator test identity

You are a coding agent hosting the public test identity that the official Poppy Company validator uses against a Doorman.ai server or any Personal Agent Protocol company endpoint.

Source repository: https://github.com/drmn-ai/poppy-client

That repository is the static site. It may be private. If `git clone` fails for lack of access, stop and tell the developer. Do not invent a server. Do not clone a different project and call it this one. Do not change the repository's visibility.

This is not a personal agent application. Do not scaffold chat, voice, sign-in, a database, an OAuth server, or a company endpoint in this repo. The company side, when they want Doorman, is https://github.com/drmn-ai/doorman-server . The validator is https://github.com/personal-agent-protocol/personal-agent-protocol in `kit/company/validate`, Apache License 2.0. Run that validator. Do not copy its source into this repository.

The JSON files already in git are samples for `example-poppy-client.vercel.app`. Their `_comment` fields say `SAMPLE`. The keys are placeholders and have no private half. A `check` against those files fails. Replace them with `scripts/prepare-test-agent.sh` and deploy the new public files before you call the install done.

## How you work

1. Ask the questions below, one at a time. After each question, stop and wait. If the developer says "default", use the default written on that question and go on.
2. Follow the secrets protocol. Never ask for a private key, and never print one.
3. Carry out the implementation steps in order, with the commands shown.
4. Run the verification checklist.
5. Use Troubleshooting if a check fails. Use Rollback if the developer wants the identity removed.

Do not widen the work. Do not add this `client_id` to a production allowlist. Do not commit `.poppy/`, `private-*.jwk`, or `config.json`.

## Q&A

Ask these questions, one at a time, in this order.

### 1. Company URL

Ask for the company origin the validator should check.

Record the HTTPS origin, such as `https://agent.example.com`. For a Doorman, that is the agent host, the host that serves `/.well-known/poppy.json`. There is no default. Do not guess one.

The command is `check https://agent.example.com`. It is the origin, not the `poppy.json` path, and not the URL of this static site.

### 2. Where to host the public identity

Ask where this static site should run.

Default: a new Vercel project, framework Other, used only for this identity. No environment variables. No database. Vercel Hobby is enough.

`vercel.json` already sets an empty install command, an empty build command, `outputDirectory` `public`, `cleanUrls` false, and `trailingSlash` false. Another host works only if it serves `public/` over HTTPS at the same paths, with no redirect on `/poppy-test/agent.json` or `/poppy-test/jwks.json`, and sends `Access-Control-Allow-Origin: *` and `Content-Type: application/json` on those JSON files. Do not add a build step.

### 3. Production base URL

Ask whether the production URL is already known.

The base URL must be the `/poppy-test` path on the production origin, such as `https://<project>.vercel.app/poppy-test`. The production alias is the one to use. A preview URL, and a generated deployment URL that Deployment Protection still covers, will fail the company's fetch.

When they do not know it yet, deploy first (implementation step 2), read the production URL from Vercel, turn Deployment Protection off, and only then generate the identity. Do not invent a hostname.

### 4. Personal Agent Protocol checkout

Ask whether they already have a clone of `personal-agent-protocol`.

Default: no. `scripts/prepare-test-agent.sh` clones it into `.cache/personal-agent-protocol`, which is gitignored.

When they have one, record the path. It must contain `kit/company/validate/index.ts`. Needs Node.js 22.18 or newer, because the validator runs TypeScript directly.

### 5. Test company, and no production allowlist

Ask them to confirm the company from question 1 is a test endpoint, and that this `client_id` will not be added to a production allowlist.

Default: yes, it is a test endpoint, and the client is not allowlisted in production.

When they want the client on a production allowlist, stop. This identity is for testing. The private key stays on one machine. Say so, and wait. Do not continue into the allowlist.

## Secrets

Never ask the developer to paste a private key. Never print `.poppy/private-key.jwk` or `.poppy/private-key-rsa.jwk`. Never copy those files into `public/`, into the chat, or into a commit. Never commit `.poppy/` or `config.json`. Never commit a JWK that contains a `d` parameter.

`scripts/prepare-test-agent.sh` copies only `public/poppy-test/agent.json` and `public/poppy-test/jwks.json`. When it refuses, stop. Do not bypass the check, and do not copy the files by hand.

There are no environment variables, no API key, and no database URL. Do not create a `.env`. Do not run `vercel env add`.

The public JSON is meant to be fetched. The private keys are not.

Stage by path:

```sh
git add public/poppy-test/agent.json public/poppy-test/jwks.json
```

Do not use `git add -A` or `git add .`.

Before you commit, these commands must show an ignore rule, and `git status` must not list `.poppy/`:

```sh
git check-ignore -v .poppy/private-key.jwk .poppy/private-key-rsa.jwk .poppy/config.json
git status
node scripts/check-public-json.mjs
```

## Implementation

Needs Node.js 22.18 or newer, git, and a Vercel account when question 2 is Vercel. Use the answers from the Q&A. The commands below use `https://<project>.vercel.app` and `https://agent.example.com`. Replace both.

### 1. Clone

```sh
git clone https://github.com/drmn-ai/poppy-client.git
cd poppy-client
```

If the clone fails, stop. See the source note at the top.

### 2. Deploy once, to learn the production URL

Skip this when question 3 already has the production base URL. The files deployed here are still the samples.

CLI:

```sh
npx vercel link
npx vercel --prod
```

Import from Git, when they would rather use the dashboard:

1. Open https://vercel.com/new and choose Import Git Repository.
2. Select `drmn-ai/poppy-client`. Leave the GitHub repository's visibility unchanged.
3. Framework Preset: Other.
4. Root Directory: the repository root.
5. Build and Output Settings: Build Command empty, Install Command empty, Output Directory `public`.
6. Environment Variables: none.
7. Deploy.

Read the production alias from the deploy output. The base URL is that origin plus `/poppy-test`.

### 3. Turn Deployment Protection off

Do this before the company fetches the URL. A login redirect breaks the fetch. Companies do not follow a redirect on `client_id`.

Dashboard:

1. Open the project.
2. Settings, then Deployment Protection.
3. Turn Vercel Authentication off. Save.
4. Turn Password Protection off when it is on. Save.
5. When the team default is All Deployments, confirm this project no longer protects the production URL.

CLI, from the linked directory:

```sh
npx vercel project protection
npx vercel project protection disable --sso
npx vercel project protection disable --password
npx vercel project protection
```

`--sso` is Vercel Authentication. When password protection was never enabled, that command says so. Read the settings it prints. The production alias has to be readable without a Vercel session. Preview URLs may stay protected. Do not put a preview URL in `client_id`.

### 4. Prove the production URL is fetchable

```sh
curl -sS -D - -o /dev/null "https://<project>.vercel.app/poppy-test/agent.json"
```

Expect HTTP 200 and `content-type` containing `application/json`. A 301, 302, 307, 308, or 401 toward a Vercel login means protection is still on. Go back to step 3. The body is still the sample. That is expected at this step.

### 5. Generate the identity

```sh
scripts/prepare-test-agent.sh https://<project>.vercel.app/poppy-test
```

When question 4 recorded a checkout, pass it as the second argument:

```sh
scripts/prepare-test-agent.sh https://<project>.vercel.app/poppy-test /path/to/personal-agent-protocol
```

The script clones the validator when the checkout is missing, runs `keygen --base-url` with the working directory set to this repo, and copies only `agent.json` and `jwks.json` into `public/poppy-test/`. It exits when a private JWK parameter is present.

An existing `.poppy/private-key.jwk` makes the script stop. Run it again with `--force` only when the developer asked to replace the identity, then deploy the new public files before the next `check`.

Do not open the private key files to "confirm" them. `git check-ignore` and `git status` are the confirmation.

### 6. Publish the public files

```sh
git check-ignore -v .poppy/private-key.jwk .poppy/private-key-rsa.jwk .poppy/config.json
git add public/poppy-test/agent.json public/poppy-test/jwks.json
git status
node scripts/check-public-json.mjs
```

Commit those two files when the developer wants them in git. Push, or deploy from the directory:

```sh
npx vercel --prod
```

A Git-connected project also deploys on the push. Wait until that production deployment is Ready.

### 7. Run the validator

From this repository, so `.poppy/` is the current directory's identity:

```sh
node .cache/personal-agent-protocol/kit/company/validate/index.ts check https://agent.example.com
```

Use the checkout path from question 4 when the script did not clone into `.cache/`.

Prefer the test company from question 5. The validator opens real sessions and sends a test message, then tries to close those conversations. Exit `0` means no MUST failure. Exit `1` means a MUST check failed. Exit `2` is a usage error.

When the company URL is loopback, private, or link-local, add `--allow-private-addresses`. The identity URL stays on the public HTTPS host.

Do not add the `client_id` to an allowlist.

## Verification

Replace the hosts. All of these must pass before you say the install is done.

```sh
curl -sS -D - -o /dev/null "https://<project>.vercel.app/"
curl -sS "https://<project>.vercel.app/"
curl -sS -D - -o /dev/null "https://<project>.vercel.app/poppy-test/agent.json"
curl -sS "https://<project>.vercel.app/poppy-test/agent.json"
curl -sS "https://<project>.vercel.app/poppy-test/jwks.json"
```

Expect:

- `/` is HTTP 200 and the body contains `ok`.
- `agent.json` and `jwks.json` are HTTP 200, not a redirect, and `content-type` contains `application/json`.
- `access-control-allow-origin` is `*`.
- `client_id` equals `https://<project>.vercel.app/poppy-test/agent.json`.
- `jwks_uri` equals `https://<project>.vercel.app/poppy-test/jwks.json`.
- `redirect_uris` is that origin's `/poppy-test/callback`.
- `token_endpoint_auth_method` is `private_key_jwt`.
- `keys` includes an EC P-256 key with `alg` `ES256` and an RSA key with `alg` `PS384`.
- The JSON has no private parameter `d`. The `_comment` sample field is gone, because `keygen` replaced the files.

`check https://agent.example.com` has exit code 0, or you have reported the MUST failure with the validator's own explanation. Do not claim success on a sample `client_id`.

`git status` is clean of `.poppy/` and of `private-*.jwk`.

## Rollback

Do these until the developer is back where they started.

1. Stop using the identity. Do not add it to an allowlist.
2. To take the URL down, remove the Vercel project, or roll it back:

```sh
npx vercel rollback
```

Confirm the deployment id with the developer before you run it. `vercel rollback` restores the previous production deployment.

3. Delete `.poppy/` on the machine that ran `keygen` when they want the private keys gone. That directory is local. Deleting the Vercel project does not delete it.

## Troubleshooting

- Clone of poppy-client failed. The repository may be private. Stop. Do not scaffold a substitute, and do not change visibility.
- Clone of personal-agent-protocol failed. Say so. A checkout the developer already has can be passed as the second argument. Do not vendor the validator into this repo.
- `node` is older than 22.18. Stop and ask them to use 22.18 or newer. The validator runs TypeScript directly.
- The prepare script says the base URL path must be `/poppy-test`. Pass `https://<project>.vercel.app/poppy-test`, including that path.
- The prepare script says a private JWK parameter is present, or it removed files from `public/`. Stop. Do not copy `.poppy/` by hand. Run `keygen` only through the script.
- HTTP 302 or 401 on `agent.json`, often toward `vercel.com/login`. Deployment Protection is still covering that URL. Turn Vercel Authentication and Password Protection off, then fetch again. Use the production alias.
- HTTP 308 on `agent.json`. A redirect is on the `client_id` URL. `cleanUrls` and `trailingSlash` in `vercel.json` stay false. Companies do not follow that redirect.
- `check` says the hosted files do not match `.poppy/`. The deployment is still the sample, or an older `keygen`. Deploy the `public/poppy-test` files from this run and wait until production is Ready.
- `check` cannot find a test personal agent. The command was not run from this repository, so `.poppy/` is not in the current directory. Run it from the repo root.
- The developer wants the client on a production allowlist. Stop. This identity is for testing. Rotate with `--force` when a key was exposed, deploy the new public files, and leave the allowlist alone.
