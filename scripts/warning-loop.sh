#!/usr/bin/env bash
# The public Pages repo batches polls so a delayed cron dispatch does not
# immediately interrupt updates. Manual refreshes can still run in parallel.
set -euo pipefail
cd snapshot
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
publish() {
  for attempt in 1 2 3; do
    git fetch --quiet origin coastal-data || continue
    # Merge by Bureau issue time, including after concurrent manual refreshes.
    git show FETCH_HEAD:warnings.json > ../previous.json 2>/dev/null || echo '{}' > ../previous.json
    node ../scripts/merge-warnings.mjs ../previous.json ../fresh.json > ../merged.json || return 1
    git restore --staged --worktree -- warnings.json 2>/dev/null || true
    git switch --detach --quiet FETCH_HEAD || return 1
    cp ../merged.json warnings.json || return 1
    git add warnings.json || return 1
    if git diff --cached --quiet; then return 0; fi
    git commit -qm "Refresh Bureau warnings" || return 1
    git push origin HEAD:coastal-data && return 0
    sleep 2
  done
  return 1
}
# Check immediately, then align to :02, :07, ... UTC. Avoid back-to-back
# downloads when a runner starts just before a boundary.
now=$(date +%s)
next=$(( (now-120)/300*300+420 ))
if ((next-now<60)); then next=$((next+300)); fi
for ((i=0; i<POLLS; i++)); do
  delay=$((next+(i-1)*300-$(date +%s)))
  if ((i==0)); then delay=0; fi
  if ((delay>0)); then sleep "$delay"; fi
  echo "Bureau check $((i+1)) of $POLLS at $(date -u)"
  result=0
  echo '{}' > ../fresh.json
  node ../scripts/warnings.mjs ../fresh.json || result=1
  publish || result=1
  if ((result)); then echo "::warning::Check incomplete, retaining previous issue for unavailable sources"; fi
done
exit "$result"
