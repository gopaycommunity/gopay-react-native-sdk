#!/usr/bin/env bash
#
# Pushes the release tag of this pipeline to the GitHub mirror, alone, then waits until npm has the
# version, and fails the step when it does not come. Called by the "Sync release to GitHub" step of
# bitbucket-pipelines.yml:
#
#   ./scripts/publish-wait.sh <release head>
#
# <release head> is the commit the release step left on master (its `release-head` artifact): the
# release commit, or $BITBUCKET_COMMIT when nothing was released. The release tags are the X.Y.Z
# tags on the commits between $BITBUCKET_COMMIT and it.
#
# The npm registry says whether a version is out (GET <registry>/<package>/<version>: 200 or 404,
# no token, no rate limit that matters here). The GitHub Actions API only gives the link to the run
# of npm-publish.yml and ends the wait early when that run failed or did not publish (not armed);
# its errors (a rate limit of the anonymous API on Bitbucket's shared IPs, 5xx, a timeout) never
# fail the step, they are retried or skipped. A registry answer other than 200 or 404 is retried
# until the deadline too.
#
# One tag per push: GitHub sends no `create` event for a push of more than three tags. The workflow
# listens on `create`, which GitHub does not skip for the [skip ci] of a release commit (it skips
# `push` and `pull_request` only). A tag the mirror has already starts nothing: then npm must have
# the version, or the step fails with how to publish it by hand.
#
# When nothing was released (the step run again, or a release that found nothing to release), the
# highest X.Y.Z tag of the repository must be on npm, so that a publish that failed earlier cannot
# turn green by running the pipeline again. Without any release tag the step passes.
#
# Env: BITBUCKET_COMMIT. Optional: GITHUB_REPO, GITHUB_REMOTE (the git remote of the mirror),
# WORKFLOW_FILE, PACKAGE, NPM_REGISTRY, POLL_SLEEP and WAIT_BUDGET_S (seconds).
set -euo pipefail

release_head="${1:?usage: $0 <release head>}"
GITHUB_REPO="${GITHUB_REPO:-gopaycommunity/gopay-react-native-sdk}"
GITHUB_REMOTE="${GITHUB_REMOTE:-github}"
WORKFLOW_FILE="${WORKFLOW_FILE:-npm-publish.yml}"
PACKAGE="${PACKAGE:-@gopaycz/gopay-react-native-sdk}"
NPM_REGISTRY="${NPM_REGISTRY:-https://registry.npmjs.org}"
API="https://api.github.com/repos/${GITHUB_REPO}"
ACTIONS_URL="https://github.com/${GITHUB_REPO}/actions/workflows/${WORKFLOW_FILE}"
# Seconds between two looks. The Actions API is asked every second look only: anonymous calls are
# capped at 60 an hour per IP, and Bitbucket runners share IPs.
POLL_SLEEP="${POLL_SLEEP:-30}"
# A deadline per tag, so slow requests cannot stretch the wait beyond it.
WAIT_BUDGET_S="${WAIT_BUDGET_S:-900}"
# Runs created before this are not ours (an earlier delivery of the same tag). A few minutes of
# slack for a runner clock behind GitHub's.
STARTED_AT_MS=$(( $(date +%s) * 1000 - 5 * 60 * 1000 ))

manual_run_help() {
  echo "  To publish $1 by hand: ${ACTIONS_URL} -> Run workflow, \"Use workflow from\" the tag $1," >&2
  echo "  tag $1, dry run unchecked. The README, \"Releasing\", says more." >&2
}

# The registry's HTTP status for one version: 200 out, 404 not yet, anything else (000 when the
# request itself failed) unknown.
npm_status() {
  local scope_escaped=${PACKAGE/\//%2f} code
  # curl writes 000 itself when the request fails; the fallback only covers a curl that wrote nothing.
  code=$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 10 --max-time 30 \
    "${NPM_REGISTRY}/${scope_escaped}/$1") || true
  printf '%s' "${code:-000}"
}

# npm_has <version>: 0 when npm has it, 1 when it has not, 2 when the registry did not say within a
# few tries.
npm_has() {
  local code tries
  for tries in 1 2 3 4 5; do
    code=$(npm_status "$1")
    case "$code" in
      200) return 0 ;;
      404) return 1 ;;
    esac
    echo "    the registry answered ${code} for $1 (try ${tries})" >&2
    if [ "${tries}" -lt 5 ]; then sleep "${POLL_SLEEP}"; fi
  done
  return 2
}

# Anonymous GET of the Actions API: the body on 200, nothing and status 1 on anything else.
actions_get() {
  local response code
  response=$(curl -sS --connect-timeout 10 --max-time 30 -w '\n%{http_code}' \
    -H 'Accept: application/vnd.github+json' "$1" 2> /dev/null) || return 1
  code=${response##*$'\n'}
  if [ "$code" != 200 ]; then
    echo "    the GitHub API answered ${code}, asked again later" >&2
    return 1
  fi
  printf '%s' "${response%$'\n'*}"
}

# The newest run created since STARTED_AT_MS: "<id> <status> <conclusion>", or nothing.
# node, not jq: node is what the node:* image is sure to have. Concatenation, not template literals,
# which shellcheck reads as shell expansions in single quotes (SC2016).
pick_run() {
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const since = Number(process.argv[1]);
      let data;
      try { data = JSON.parse(s); } catch { console.log(""); return; }
      const runs = (data.workflow_runs || []).filter((r) => Date.parse(r.created_at) >= since);
      const run = runs[0];
      console.log(run ? run.id + " " + run.status + " " + (run.conclusion || "") : "");
    });
  ' "$1"
}

# The conclusion of the run's publish job, "missing", or "unreadable" for a body that is no JSON.
# The job is the one whose name starts with "Publish " (the other is "Build …"): GitHub expands the
# name "Publish X.Y.Z" only for a job that ran, and lists a skipped one under its unexpanded
# expression, "Publish ${{ (inputs.tag || github.ref_name) }}".
publish_job_conclusion() {
  node -e '
    let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      let data;
      try { data = JSON.parse(s); } catch { console.log("unreadable"); return; }
      const job = (data.jobs || []).find((j) => String(j.name || "").startsWith("Publish "));
      console.log(job ? job.conclusion || "unknown" : "missing");
    });
  '
}

# wait_for_npm <tag>: returns when npm has the version; exits 1 at the deadline or when the run
# ended without publishing.
wait_for_npm() {
  local tag=$1 deadline looks=0 code body run_id="" status="" conclusion="" job run_url=""
  local runs_url="${API}/actions/workflows/${WORKFLOW_FILE}/runs?event=create&branch=${tag}&per_page=5"
  deadline=$(( $(date +%s) + WAIT_BUDGET_S ))
  while [ "$(date +%s)" -lt "${deadline}" ]; do
    sleep "${POLL_SLEEP}"
    looks=$(( looks + 1 ))

    code=$(npm_status "${tag}")
    if [ "${code}" = 200 ]; then
      echo "    ${PACKAGE} ${tag} is on npm${run_url:+ (${run_url})}"
      return 0
    fi
    if [ "${code}" != 404 ]; then echo "    the registry answered ${code}, asked again later"; fi

    # The run, every second look, once it is done no more.
    if [ $(( looks % 2 )) -eq 1 ] && [ "${status}" != completed ]; then
      if body=$(actions_get "${runs_url}"); then
        read -r run_id status conclusion <<< "$(printf '%s' "${body}" | pick_run "${STARTED_AT_MS}")"
        if [ -n "${run_id}" ]; then
          run_url="https://github.com/${GITHUB_REPO}/actions/runs/${run_id}"
          echo "    run ${run_url}: ${status} ${conclusion}"
        fi
      fi
      if [ "${status}" = completed ]; then
        if [ "${conclusion}" != success ]; then
          # The publish may have gone through before the run failed: the registry has the last word.
          if npm_has "${tag}"; then
            echo "    ${PACKAGE} ${tag} is on npm, although the run ended as '${conclusion}': ${run_url}"
            return 0
          fi
          echo "The publish of ${tag} ended as '${conclusion}', npm does not have it: ${run_url}" >&2
          exit 1
        fi
        # A run that is not armed (GOPAY_NPM_PUBLISH) succeeds without its publish job. When the
        # jobs cannot be read, the registry decides at the deadline.
        if body=$(actions_get "${API}/actions/runs/${run_id}/jobs"); then
          job=$(printf '%s' "${body}" | publish_job_conclusion)
          if [ "${job}" != success ] && [ "${job}" != unreadable ]; then
            echo "The run for ${tag} built the package but did not publish it (publish job: ${job})." >&2
            echo "  The repository variable GOPAY_NPM_PUBLISH is probably not 'true'. ${run_url}" >&2
            exit 1
          fi
        fi
      fi
    fi
  done
  echo "npm does not have ${PACKAGE} ${tag} after ${WAIT_BUDGET_S} s." >&2
  if [ -n "${run_url}" ]; then
    echo "  Run: ${run_url}" >&2
  else
    echo "  No run of ${WORKFLOW_FILE} for ${tag} was seen: ${ACTIONS_URL}" >&2
  fi
  manual_run_help "${tag}"
  exit 1
}

# --- the release tags of this pipeline --------------------------------------------------------
new_commits=$(git rev-list "${BITBUCKET_COMMIT}..${release_head}")
tags=$(for sha in ${new_commits}; do git tag --points-at "${sha}"; done \
  | { grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' || test $? -eq 1; } \
  | sort -V)

if [ -n "${new_commits}" ] && [ -z "${tags}" ]; then
  echo "${release_head} is a new commit without a release tag: refusing to skip a publish." >&2
  exit 1
fi

if [ -z "${tags}" ]; then
  highest=$(git tag --list | { grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' || test $? -eq 1; } | sort -V | tail -n 1)
  if [ -z "${highest}" ]; then
    echo "Nothing was released in this pipeline, and there is no release yet."
    exit 0
  fi
  status=0
  npm_has "${highest}" || status=$?
  case "${status}" in
    0)
      echo "Nothing was released in this pipeline; the newest release ${highest} is on npm."
      exit 0 ;;
    1)
      echo "Nothing was released in this pipeline, but the newest release ${highest} is not on npm." >&2
      manual_run_help "${highest}"
      exit 1 ;;
    *)
      echo "Nothing was released in this pipeline; the registry did not say whether ${highest} is on npm." >&2
      exit 1 ;;
  esac
fi

for tag in ${tags}; do
  # Own line: a failing ls-remote ends the step.
  remote_tag=$(git ls-remote --tags "${GITHUB_REMOTE}" "refs/tags/${tag}")
  if [ -n "${remote_tag}" ]; then
    # Pushing it again starts no publish: npm has it, or it has to be published by hand.
    status=0
    npm_has "${tag}" || status=$?
    if [ "${status}" -eq 0 ]; then
      echo "The mirror has ${tag} already, and npm has ${PACKAGE} ${tag}."
      continue
    fi
    if [ "${status}" -eq 1 ]; then
      echo "The mirror has ${tag} already, so pushing it starts no publish, and npm does not have it." >&2
    else
      echo "The mirror has ${tag} already, and the registry did not say whether npm has it." >&2
    fi
    manual_run_help "${tag}"
    exit 1
  fi

  echo "==> Pushing ${tag}"
  git push "${GITHUB_REMOTE}" "refs/tags/${tag}"

  echo "==> Waiting until npm has ${PACKAGE} ${tag}"
  wait_for_npm "${tag}"
done
