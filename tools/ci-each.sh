#!/usr/bin/env bash
# Runs each argument as a shell command from the repository's root, every one even when an earlier
# one fails, and fails at the end if any did, naming them. CI folds small checks into one job with it.
#
#   tools/ci-each.sh "bun run format:check" "cd packages/family && bun test"
cd "$(dirname "$0")/.." || exit 1
root=$PWD
failed=()
for cmd in "$@"; do
	echo "::group::$cmd"
	start=$SECONDS
	(cd "$root" && bash -eo pipefail -c "$cmd")
	code=$?
	echo "::endgroup::"
	if [ "$code" -ne 0 ]; then
		failed+=("$cmd")
		echo "::error::failed ($code) after $((SECONDS - start))s: $cmd"
	else
		echo "ok after $((SECONDS - start))s: $cmd"
	fi
done
if [ "${#failed[@]}" -gt 0 ]; then
	printf 'failed: %s\n' "${failed[@]}"
	exit 1
fi
