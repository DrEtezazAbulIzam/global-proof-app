#!/usr/bin/env bash
# Every test in one run, before a release. Writes a summary to test-results.md (and exits 1 if anything failed).
#   1 unit tests (core)            2 API tests (pytest)             3 accuracy on the lab answer keys (bench)
#   4 PDF reading order            5 GEC benchmarks, ERRANT (--gec)  6 end-to-end, web app + dashboard (--e2e)
# Usage: bash scripts/test-all.sh [--gec] [--e2e]     (--all = both)
# Paths: GP_API, GP_LAB (default: sibling folders), GP_MED (medical set, test/medical/README.md), GP_GEC_DATA (GEC data, see packages/core/test/gec/README.md)
set -uo pipefail
APP=$(cd "$(dirname "$0")/.." && pwd)
API=${GP_API:-$APP/../global-proof-api}
LAB=${GP_LAB:-$APP/../global-proof-lab}
GEC=${GP_GEC_DATA:-/tmp/gecdata}
OUT=$APP/test-results.md
WANT_GEC=0; WANT_E2E=0
for a in "$@"; do case $a in --gec) WANT_GEC=1;; --e2e) WANT_E2E=1;; --all) WANT_GEC=1; WANT_E2E=1;; esac; done
fails=0
echo "# Test results $(date '+%Y-%m-%d %H:%M')" > "$OUT"
echo "Commit $(git -C "$APP" rev-parse --short HEAD)" >> "$OUT"
step() { echo; echo "== $1"; echo -e "\n## $1\n\`\`\`" >> "$OUT"; }
done_step() { local rc=$1; echo '```' >> "$OUT"; if [ "$rc" -ne 0 ]; then fails=$((fails+1)); echo "**FAILED**" >> "$OUT"; echo "FAILED"; fi; }

step "1. Unit tests (core)"
(cd "$APP/packages/core" && npx vitest run 2>&1 | grep -E "Test Files|Tests |FAIL" | tee -a "$OUT"; exit "${PIPESTATUS[0]}"); done_step $?

if [ -d "$API" ]; then
  step "2. API tests"
  (cd "$API" && python3 -m pytest -q 2>&1 | tail -3 | tee -a "$OUT"; exit "${PIPESTATUS[0]}"); done_step $?
fi

if [ -d "$LAB/testset" ]; then
  for set in generated heldout; do
    step "3. Accuracy on the answer keys: $set"
    (cd "$APP/packages/core" && npx tsx test/bench.ts $set --json /tmp/bench-$set.json >/dev/null 2>&1 \
      && python3 -c "import json; r=json.load(open('/tmp/bench-$set.json')); print(f\"recall {r['recall']:.3f}  precision {r['precision']:.3f}  ({r['caught']}/{r['total']} errors, {r['falseAlarms']} false alarms)\"); exit(0 if r['recall']>=0.97 and r['precision']>=0.95 else 1)" \
      | tee -a "$OUT"; exit "${PIPESTATUS[0]}"); done_step $?
  done
fi

MED=${GP_MED:-/tmp/medpmc}
if [ -d "$MED/injected" ]; then
  step "3. Accuracy on published medical articles with known errors (PubMed Central)"
  (cd "$APP/packages/core" && npx tsx test/bench.ts "$MED/injected" --json /tmp/bench-med.json >/dev/null 2>&1 \
    && python3 -c "import json; r=json.load(open('/tmp/bench-med.json')); print(f\"recall {r['recall']:.3f}  precision {r['precision']:.3f}  ({r['caught']}/{r['total']} errors, {r['falseAlarms']} other findings)\")" \
    | tee -a "$OUT"; exit "${PIPESTATUS[0]}"); done_step $?
fi

step "4. PDF reading order (normalized edit distance, as OmniDocBench)"
(cd "$APP/packages/core" && python3 test/order/gen.py /tmp/gp-order >/dev/null && npx tsx test/order/order.ts /tmp/gp-order 2>&1 | tee -a "$OUT"; exit "${PIPESTATUS[0]}"); done_step $?

if [ $WANT_GEC = 1 ]; then
  for name in jfleg bea19dev; do
    step "5. GEC benchmark (ERRANT): $name"
    (cd "$APP/packages/core" && npx tsx test/gec/run.ts "$GEC/$name.src.jsonl" "$GEC/$name.out.jsonl" >/dev/null 2>&1 \
      && python3 -c "import json; open('$GEC/$name.hyp.txt','w').write('\n'.join(json.loads(l)['hyp'] for l in open('$GEC/$name.out.jsonl'))+'\n')" \
      && bash test/gec/score.sh "$GEC" $name "$GEC/$name.hyp.txt" 2>/dev/null | grep -A2 "^TP" | grep -v "^--" | head -5 | tee -a "$OUT"; exit "${PIPESTATUS[0]}"); done_step $?
  done
fi

if [ $WANT_E2E = 1 ]; then
  step "6. End to end (web app, phone and desktop, ar/en/tr, dashboard)"
  (bash "$APP/e2e/up.sh" --rebuild >/tmp/gp-up.log 2>&1 && python3 "$APP/e2e/suite.py" --out /tmp/gp-e2e 2>/dev/null | grep -E "^(PASS|FAIL)|passed" | tee -a "$OUT"; exit "${PIPESTATUS[0]}"); done_step $?
fi

echo; echo "$fails step(s) failed — summary in $OUT"
echo -e "\n**$fails step(s) failed**" >> "$OUT"
exit $((fails > 0))
