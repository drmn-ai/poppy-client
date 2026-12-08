# Poppy client

This is the public identity of a test personal agent for the [Poppy Company validator](https://github.com/personal-agent-protocol/personal-agent-protocol/tree/main/kit/company/validate). Deploy it on Vercel, then point the validator at a [Doorman.ai server](https://github.com/drmn-ai/doorman-server) or any other Personal Agent Protocol company endpoint.

It is a static site. It serves the files under `public/`. It has no environment variables and no database.

A coding agent can follow [docs/AI-install.md](docs/AI-install.md).

## What this is not

This is not a personal agent application. It does not talk to people, hold a session, or call a company on its own. The validator does that, on your machine, with the private keys from `keygen`.

This is not a company endpoint. It does not serve `/.well-known/poppy.json`, chat, or voice. [doorman-server](https://github.com/drmn-ai/doorman-server) is the company side.

The JSON files shipped in git are samples. `public/poppy-test/agent.json` and `public/poppy-test/jwks.json` use the placeholder host `example-poppy-client.vercel.app` and placeholder public keys. Each file has a `_comment` field that says `SAMPLE`. Those keys have no private half. Replace them before you treat the deployment as a working identity. Output from `keygen` has no `_comment` field. `scripts/prepare-test-agent.sh` overwrites both files.

## Architecture

The validator runs on your machine. This site publishes the public half of the identity it creates.

- **Your machine** runs `keygen` and later `check`. `keygen` writes `.poppy/` in this repository. `private-key.jwk` is the EC P-256 key (ES256). `private-key-rsa.jwk` is the RSA key (PS384). Both are mode `0600`. `config.json` holds the `client_id` and a random user id per company. `.poppy/` is gitignored. The private keys stay here.
- **This site** serves `public/` on Vercel. The company fetches `https://<project>.vercel.app/poppy-test/agent.json` and `https://<project>.vercel.app/poppy-test/jwks.json` over HTTPS. `client_id` is the `agent.json` URL. Companies fetch that URL and do not follow a redirect.
- **The company** is a Doorman agent host, or any Personal Agent Protocol endpoint. `check` sends the validator's test traffic there. This repository does not implement that endpoint.

| Path | Role |
| --- | --- |
| `public/index.html` | Body is `ok`. |
| `public/poppy-test/agent.json` | Client metadata. `client_id` is this file's own URL. |
| `public/poppy-test/jwks.json` | Public EC P-256 ES256 key and public RSA PS384 key. |
| `.poppy/private-key.jwk` | Local ES256 private key. Never deployed. |
| `.poppy/private-key-rsa.jwk` | Local PS384 private key. Never deployed. |
| `.poppy/config.json` | Local `client_id` and per-company user ids. Never deployed. |

`vercel.json` skips install and build, publishes `public/`, and leaves `cleanUrls` and `trailingSlash` off so `/poppy-test/agent.json` is the URL that is fetched. Responses for `/poppy-test/:file.json` send `Access-Control-Allow-Origin: *`, `Content-Type: application/json`, and `Cache-Control: public, max-age=0, must-revalidate`. The cache header matters after you rotate keys: a stale `jwks.json` fails the next check.

## Quick start

Needs Node.js 22.18 or newer for the prepare script and the validator. The validator runs its TypeScript directly. The site itself has no install and no build.

```sh
git clone https://github.com/drmn-ai/poppy-client.git
cd poppy-client
```

Then, in order: deploy, turn Deployment Protection off for the production URL, generate an identity for that URL, deploy the new public files, and run `check` against the company. The samples are enough for the first deploy, so you can learn the production hostname. They are not a working identity.

## Deploy on Vercel

Use a new Vercel project for this identity only. Framework **Other**. Root directory unchanged. No environment variables. Vercel Hobby is enough.

`vercel.json` sets an empty install command, an empty build command, and `outputDirectory` to `public`. An empty build command skips the build. Leave the dashboard overrides empty if you open them, so they do not fight the file.

The production URL has to answer a fetch with HTTP 200 and no login page. A redirect to Vercel login breaks the company, because it fetches `client_id` and does not follow redirects. Preview URLs can stay protected. Point `client_id` at the production alias (`https://<project>.vercel.app`), not at a preview URL and not at a generated deployment URL that Standard Protection still covers.

### CLI

```sh
npx vercel link
npx vercel --prod
```

`vercel --prod` deploys to production. Read the production URL from the command output.

### Import from Git

1. Open [vercel.com/new](https://vercel.com/new) and choose **Import Git Repository**.
2. Select `drmn-ai/poppy-client`. The Git account connected to Vercel needs access to that repository. Leave the GitHub repository's visibility as it is.
3. Framework Preset: **Other**.
4. Root Directory: the repository root.
5. Open Build and Output Settings. Build Command: empty. Install Command: empty. Output Directory: `public`.
6. Environment Variables: add none.
7. Deploy.

The first production deployment serves the sample files. Generate your own identity and deploy again before you run `check`.

### Turn Deployment Protection off

New projects start with Standard Protection and Vercel Authentication, unless the team default says otherwise. Standard Protection leaves the production domain public and protects other deployment URLs. **All Deployments** protects the production URL too. A password on the project does the same. Either one sends the company's fetch to a login wall.

Do this on the project before anyone relies on the URL.

1. Open the project in the Vercel dashboard.
2. Go to **Settings**, then **Deployment Protection**.
3. Under **Vercel Authentication**, turn the toggle off. Save.
4. If **Password Protection** is on, turn it off. Save.
5. If the team default is **All Deployments**, confirm this project no longer uses that scope. The project setting is the one the fetch sees.
6. Fetch the production URL with `curl` (see [Verify](#verify)). HTTP 200 and a JSON body means the URL is open. A 301, 302, 307, 308, or 401 toward a Vercel login means protection is still on that URL.

From a linked directory, the CLI prints the same settings and turns those two methods off:

```sh
npx vercel project protection
npx vercel project protection disable --sso
npx vercel project protection disable --password
npx vercel project protection
```

`--sso` is Vercel Authentication. If password protection was never turned on, the password command says so. Check the printed settings. The production alias must be readable without a Vercel session.

Redeploy after you change protection when the URL you already shared still redirects.

## Generate your own identity

Run this from any directory. The script finds the repository from its own path and writes `.poppy/` at the repository root.

```sh
scripts/prepare-test-agent.sh https://<project>.vercel.app/poppy-test
```

The base URL is the `/poppy-test` path on the production origin. `https://<project>.vercel.app` alone is rejected, because the files are served at `/poppy-test/agent.json` and `/poppy-test/jwks.json`.

When you already have a Personal Agent Protocol checkout:

```sh
scripts/prepare-test-agent.sh https://<project>.vercel.app/poppy-test ~/src/personal-agent-protocol
```

With no path, the script clones [personal-agent-protocol](https://github.com/personal-agent-protocol/personal-agent-protocol) into `.cache/personal-agent-protocol` (gitignored) when `kit/company/validate/index.ts` is missing. It then runs:

```sh
node <pap>/kit/company/validate/index.ts keygen --base-url https://<project>.vercel.app/poppy-test
```

`keygen` writes `.poppy/agent.json`, `.poppy/jwks.json`, `.poppy/config.json`, `.poppy/private-key.jwk`, and `.poppy/private-key-rsa.jwk`. The script copies **only** `agent.json` and `jwks.json` into `public/poppy-test/`. Before and after the copy it rejects a JWK private parameter: `d`, and the other private members `p`, `q`, `dp`, `dq`, `qi`, `oth`, and `k`. A private-key filename under `public/` stops the script.

Commit the two public files and deploy again:

```sh
git check-ignore -v .poppy/private-key.jwk .poppy/private-key-rsa.jwk .poppy/config.json
git add public/poppy-test/agent.json public/poppy-test/jwks.json
git status
node scripts/check-public-json.mjs
npx vercel --prod
```

`git status` must not list `.poppy/`. `git check-ignore` must print an ignore rule for each private file. Add those two paths by name. `git add -A` will also stage other edits you did not mean to publish.

`node scripts/check-public-json.mjs` is the same JSON check CI runs. It parses the public JSON, checks the client metadata shape, and rejects private JWK parameters.

## Run check

Run `check` from this repository, so the validator loads `.poppy/` from the current directory. Replace the company origin. For a Doorman, that origin is the agent host (`https://agent.<your-site>`), the host that serves `/.well-known/poppy.json`.

```sh
node .cache/personal-agent-protocol/kit/company/validate/index.ts check https://agent.example.com
```

Use the path you passed to the prepare script when the checkout is somewhere else.

Prefer a test company. The validator opens real sessions and sends a test message. At the end it tries to close the conversations it created. Exit codes, from the validator: `0` no MUST failures, `1` a MUST check failed, `2` usage error.

Pass `--allow-private-addresses` when the company URL is a loopback, private, or link-local address. The test identity itself stays on the public HTTPS host. The validator's README covers milestones, `--only`, and the local-issuer note: [kit/company/validate](https://github.com/personal-agent-protocol/personal-agent-protocol/blob/main/kit/company/validate/README.md).

## Verify

Replace the host with the production alias.

```sh
curl -sS -D - -o /dev/null "https://<project>.vercel.app/"
curl -sS "https://<project>.vercel.app/"
curl -sS -D - -o /dev/null "https://<project>.vercel.app/poppy-test/agent.json"
curl -sS "https://<project>.vercel.app/poppy-test/agent.json"
curl -sS "https://<project>.vercel.app/poppy-test/jwks.json"
```

Expect:

- `/` is HTTP 200 and the body contains `ok`.
- `agent.json` and `jwks.json` are HTTP 200. The status is not 301, 302, 307, or 308. There is no `Location` pointing at a Vercel login.
- `content-type` contains `application/json`.
- `access-control-allow-origin` is `*`.
- `client_id` is `https://<project>.vercel.app/poppy-test/agent.json`.
- `jwks_uri` is `https://<project>.vercel.app/poppy-test/jwks.json`.
- `redirect_uris` is `["https://<project>.vercel.app/poppy-test/callback"]`.
- `token_endpoint_auth_method` is `private_key_jwt`.
- `keys` includes an EC P-256 key with `alg` `ES256` and an RSA key with `alg` `PS384`.
- Neither document contains a private JWK parameter named `d`.

The sample placeholder fails a real `check`, because no private key matches it. Run [Generate your own identity](#generate-your-own-identity) and deploy those files first.

## Test-only identity

This identity is for testing. The private key is on your machine. Do not put this `client_id` on a production allowlist.

Rotate by running the prepare script again with `--force`, deploying the new `public/poppy-test` files, and then running `check`. `--force` replaces the keys. When the base URL is unchanged, `keygen` keeps the per-company user ids already stored in `.poppy/config.json`.

```sh
scripts/prepare-test-agent.sh --force https://<project>.vercel.app/poppy-test
```

If a private key was copied into `public/`, printed, or committed, treat it as exposed. Run `--force`, deploy the new public files, and stop using the old key. Remove the exposed file from the tree before you push.

## Credit

`keygen` and `check` are the Poppy Company validator from the Personal Agent Protocol repository, in [`kit/company/validate`](https://github.com/personal-agent-protocol/personal-agent-protocol/tree/main/kit/company/validate), under the Apache License, Version 2.0. This repository does not vendor that code. It clones the repository when you ask it to, and it hosts the public files `keygen` writes.

Hosting this identity does not mean the Personal Agent Protocol project, or the owners of the Poppy or Personal Agent Protocol names, endorse this repository. See [NOTICE](NOTICE).

## License

Apache License, Version 2.0. Copyright 2026 Arnaud C. Budkiewicz. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
