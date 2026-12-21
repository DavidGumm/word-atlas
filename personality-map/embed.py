# Turns trait names into 1024-number vectors with Qwen3-Embedding 0.6B, run locally with MLX.
# Reads {"id": "text to embed", ...} on stdin and writes {"id": [numbers], ...} to stdout.
# The map builds call this for new or renamed traits only, and cache the result in embeddings.json.
import json, sys, glob, os
import mlx.core as mx
from mlx_lm import load
want = json.load(sys.stdin)
path = glob.glob(os.path.expanduser('~/.cache/huggingface/hub/models--majentik--Qwen3-Embedding-0.6B-MLX-4bit/snapshots/*'))[0]
model, tok = load(path)
out = {}
for id, text in want.items():
    toks = tok.encode(text) + [tok.eos_token_id]  # last-token pooling, as Qwen3-Embedding expects
    h = model.model(mx.array([toks]))[0, -1]
    out[id] = [round(float(x), 5) for x in (h / mx.linalg.norm(h)).tolist()]
json.dump(out, sys.stdout)
