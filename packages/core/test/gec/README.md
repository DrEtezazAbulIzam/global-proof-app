# GEC benchmarks (ERRANT)

The device engine (Light level) is scored with ERRANT v3, the scorer of the BEA-2019 shared task:
span-based correction and detection, precision / recall / F0.5, and a table per error type.

| Set | Texts | References | Source |
|---|---|---|---|
| BEA-2019 dev (W&I+LOCNESS) | 350 essays | 1 | Hugging Face `martinsr/wi_locness` (config `wi`, validation) |
| JFLEG test | 748 sentences | 4 | Hugging Face `jhu-clsp/jfleg` (test) |

Setup (once):

```sh
pip install errant pyarrow sacremoses
# spaCy English model (if pip cannot reach GitHub, the same wheel is on Hugging Face: spacy/en_core_web_sm)
python3 -m spacy download en_core_web_sm
mkdir -p /tmp/gecdata   # put wi_dev.parquet and jfleg_test.parquet here
python3 prep.py /tmp/gecdata
```

Run:

```sh
npx tsx test/gec/run.ts /tmp/gecdata/bea19dev.src.jsonl /tmp/gecdata/bea19dev.out.jsonl
python3 -c "import json; open('/tmp/gecdata/bea19dev.hyp.txt','w').write('\n'.join(json.loads(l)['hyp'] for l in open('/tmp/gecdata/bea19dev.out.jsonl'))+'\n')"
bash test/gec/score.sh /tmp/gecdata bea19dev /tmp/gecdata/bea19dev.hyp.txt
python3 test/gec/bysource.py /tmp/gecdata bea19dev     # precision of each engine and rule
```

Another GECToR checkpoint (e.g. a larger one exported with `global-proof-lab/tools/export_gector_onnx.py`) is
measured by setting `GLOBAL_PROOF_MODEL_DIR` before `run.ts`.

These sets are learner essays, not medical papers: they compare the engine with published systems and show which
engines and rules make wrong suggestions. Accuracy on medical writing is measured on the reviewed medical set
(`test/medical/`).
