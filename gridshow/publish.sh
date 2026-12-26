#!/usr/bin/env bash
# Used by the action: puts the files of a folder on a branch of their own, without history.
# Usage: publish.sh FOLDER BRANCH   (needs GITHUB_REPOSITORY, GITHUB_SERVER_URL and TOKEN)
set -euo pipefail
folder=$1 branch=$2
fail() { echo "::error::$*"; exit 1; }
[[ $branch =~ ^[A-Za-z0-9][A-Za-z0-9._/-]*$ ]] || fail "not a branch name: $branch"
cd "$folder"
git init -q -b "$branch" .
auth=$(printf 'x-access-token:%s' "$TOKEN" | base64 | tr -d '\n')
remote=$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git
git() { command git -c "http.$GITHUB_SERVER_URL/.extraheader=AUTHORIZATION: basic $auth" "$@"; }

# Only a branch that this action made is ever replaced: it has the file .gridshow.
old=$(git ls-remote "$remote" "refs/heads/$branch" | cut -f1)
if [ -n "$old" ]; then
  git fetch -q --depth 1 "$remote" "$old"
  command git cat-file -e "$old:.gridshow" 2>/dev/null || fail "The branch $branch has other things on it, so it was left alone. Choose another one with the input \"branch\"."
fi
echo "This branch is made new by https://github.com/osman1159ss-bot/gridshow every day. Do not keep anything here." > .gridshow
command git add -A
command git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "Today's show"
git push -q --force-with-lease="refs/heads/$branch:$old" "$remote" "HEAD:refs/heads/$branch"
