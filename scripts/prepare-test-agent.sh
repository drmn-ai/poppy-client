#!/usr/bin/env bash
# Write public/poppy-test/agent.json and jwks.json from the Poppy Company validator.
# Private keys stay in .poppy/. This script copies only the two public files, and
# it exits if either file contains a private JWK parameter.

set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd) || exit
REPO_ROOT=$(cd "$SCRIPT_DIR/.." && pwd) || exit
PAP_REPO="https://github.com/personal-agent-protocol/personal-agent-protocol.git"

usage() {
  cat <<'EOF'
Usage: scripts/prepare-test-agent.sh [--force] <base-url> [pap-clone]

  base-url    HTTPS URL of this site's /poppy-test path, for example
              https://your-project.vercel.app/poppy-test
  pap-clone   Checkout of personal-agent-protocol. When omitted, the
              script uses .cache/personal-agent-protocol and clones
              https://github.com/personal-agent-protocol/personal-agent-protocol
              there when kit/company/validate/index.ts is missing.
  --force     Replace an existing .poppy/ identity. Deploy the new public
              files after this. The previous key stops matching.

The validator's keygen writes .poppy/ in this repository. Only agent.json
and jwks.json are copied to public/poppy-test/. private-key.jwk,
private-key-rsa.jwk, and config.json stay in .poppy/. The copy is aborted
when a JWK contains a private parameter (d, p, q, dp, dq, qi, oth, or k).
EOF
}

die() {
  printf '%s\n' "$1" >&2
  exit "${2:-1}"
}

FORCE=0
BASE_URL=""
PAP_ARG=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --force)
      FORCE=1
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    --)
      shift
      break
      ;;
    -*)
      usage >&2
      die "Unknown option: $1" 2
      ;;
    *)
      if [[ -z "$BASE_URL" ]]; then
        BASE_URL=$1
      elif [[ -z "$PAP_ARG" ]]; then
        PAP_ARG=$1
      else
        usage >&2
        die "Too many arguments." 2
      fi
      shift
      ;;
  esac
done

while [[ $# -gt 0 ]]; do
  if [[ -z "$BASE_URL" ]]; then
    BASE_URL=$1
  elif [[ -z "$PAP_ARG" ]]; then
    PAP_ARG=$1
  else
    usage >&2
    die "Too many arguments." 2
  fi
  shift
done

if [[ -z "$BASE_URL" ]]; then
  usage >&2
  die "A base URL is required." 2
fi

ORIG_PWD=$(pwd)
if [[ -n "$PAP_ARG" ]]; then
  if [[ "$PAP_ARG" = /* ]]; then
    PAP_DIR=$PAP_ARG
  else
    PAP_DIR=$ORIG_PWD/$PAP_ARG
  fi
else
  PAP_DIR=$REPO_ROOT/.cache/personal-agent-protocol
fi

if ! command -v node >/dev/null 2>&1; then
  die "node is required (22.18 or newer)."
fi

node -e '
const parts = process.versions.node.split(".").map(Number);
const major = parts[0];
const minor = parts[1];
if (major < 22 || (major === 22 && minor < 18)) {
  console.error("Node.js 22.18 or newer is required (this is " + process.versions.node + "). The validator runs TypeScript directly.");
  process.exit(1);
}
'

NORMALIZED=$(node "$REPO_ROOT/scripts/check-public-json.mjs" --normalize "$BASE_URL")

cd "$REPO_ROOT" || exit

if [[ -d public ]]; then
  private_in_public=()
  while IFS= read -r -d '' path; do
    private_in_public+=("$path")
  done < <(find public -type f \( -name 'private-*.jwk' -o -path 'public/poppy-test/config.json' \) -print0)
  if ((${#private_in_public[@]} > 0)); then
    printf 'Refusing to continue. Private material is already under public/:\n' >&2
    printf '  %s\n' "${private_in_public[@]}" >&2
    die "Remove those files. They must not be deployed."
  fi
fi

if [[ -f .poppy/private-key.jwk && "$FORCE" -eq 0 ]]; then
  die "A test identity already exists in .poppy/private-key.jwk. Run again with --force to replace it, then deploy the new public/poppy-test files. The previous key stops matching the hosted jwks.json."
fi

VALIDATOR=$PAP_DIR/kit/company/validate/index.ts
if [[ ! -f "$VALIDATOR" ]]; then
  if [[ -e "$PAP_DIR" ]]; then
    die "$PAP_DIR exists but kit/company/validate/index.ts is missing. Pass a Personal Agent Protocol checkout, or remove that path so it can be cloned."
  fi
  if ! command -v git >/dev/null 2>&1; then
    die "git is required to clone the Personal Agent Protocol repository."
  fi
  mkdir -p -- "$(dirname "$PAP_DIR")"
  git clone --depth 1 "$PAP_REPO" "$PAP_DIR"
fi

if [[ ! -f "$VALIDATOR" ]]; then
  die "The validator is still missing at $VALIDATOR."
fi

keygen_args=(keygen --base-url "$NORMALIZED")
if [[ "$FORCE" -eq 1 ]]; then
  keygen_args+=(--force)
fi

node "$VALIDATOR" "${keygen_args[@]}"

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  for secret in .poppy/private-key.jwk .poppy/private-key-rsa.jwk .poppy/config.json; do
    if [[ -e "$secret" ]] && ! git check-ignore -q -- "$secret"; then
      die "Refusing to continue: $secret is not ignored by git. Fix .gitignore before publishing public files."
    fi
  done
fi

src_agent=.poppy/agent.json
src_jwks=.poppy/jwks.json
dest_dir=public/poppy-test
dest_agent=$dest_dir/agent.json
dest_jwks=$dest_dir/jwks.json

for src in "$src_agent" "$src_jwks"; do
  case "$(basename "$src")" in
    agent.json | jwks.json) ;;
    *) die "Refusing to copy $(basename "$src"). Only agent.json and jwks.json are public." ;;
  esac
done

node "$REPO_ROOT/scripts/check-public-json.mjs" --pair "$src_agent" "$src_jwks"

mkdir -p -- "$dest_dir"

for dest in "$dest_agent" "$dest_jwks"; do
  if [[ -L "$dest" ]]; then
    die "Refusing to write $dest because it is a symlink."
  fi
done

install -m 0644 -- "$src_agent" "$dest_agent"
install -m 0644 -- "$src_jwks" "$dest_jwks"

if ! node "$REPO_ROOT/scripts/check-public-json.mjs" --pair "$dest_agent" "$dest_jwks"; then
  rm -f -- "$dest_agent" "$dest_jwks"
  die "Removed the public copies because they failed the public-key check."
fi

leftover=()
while IFS= read -r -d '' path; do
  leftover+=("$path")
done < <(find public -type f \( -name 'private-*.jwk' -o -path 'public/poppy-test/config.json' \) -print0)
if ((${#leftover[@]} > 0)); then
  rm -f -- "${leftover[@]}" "$dest_agent" "$dest_jwks"
  die "Refusing to leave private material in public/."
fi

display_validator=$VALIDATOR
case "$VALIDATOR" in
  "$REPO_ROOT"/*) display_validator=${VALIDATOR#"$REPO_ROOT"/} ;;
esac

client_id=$(node -e 'const fs = require("node:fs"); process.stdout.write(JSON.parse(fs.readFileSync(process.argv[1], "utf8")).client_id);' "$dest_agent")

printf '\nPublic files written:\n  %s\n  %s\n' "$dest_agent" "$dest_jwks"
printf 'Private keys are in .poppy/ and are gitignored.\n'
printf 'client_id: %s\n' "$client_id"
printf 'Deploy the two public files, then from this directory run:\n'
printf '  node %s check https://agent.example.com\n' "$display_validator"
