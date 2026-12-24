#!/usr/bin/env bash
# Score a system output with ERRANT (the BEA-2019 scorer): span-based correction and detection, P / R / F0.5.
# Usage: score.sh DATA_DIR NAME HYP.txt
set -euo pipefail
d=$1; name=$2; hyp=$3
refs=$(ls "$d/$name".ref*.txt | sort)
[ -f "$d/$name.ref.m2" ] || errant_parallel -orig "$d/$name.orig.txt" -cor $refs -out "$d/$name.ref.m2" >/dev/null
errant_parallel -orig "$d/$name.orig.txt" -cor "$hyp" -out "$hyp.m2" >/dev/null
echo "== $name: correction (span, edit must match)"
errant_compare -hyp "$hyp.m2" -ref "$d/$name.ref.m2"
echo "== $name: detection (span only)"
errant_compare -hyp "$hyp.m2" -ref "$d/$name.ref.m2" -ds
echo "== $name: per error type"
errant_compare -hyp "$hyp.m2" -ref "$d/$name.ref.m2" -cat 2
