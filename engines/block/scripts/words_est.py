import json, re, sys
from pathlib import Path
P = Path(sys.argv[1]); S = json.loads((P/'script.json').read_text()); LN = json.loads((P/'data/lines.json').read_text())['lines']
out = []
for i, ln in enumerate(LN):
    toks = S['lines'][i]['text'].split(); w = [len(re.sub(r'[^A-Za-z0-9]', '', t)) + 2.5 for t in toks]
    tot = sum(w); a, b = ln['start'], ln['end']; t = a
    # reserve pauses after commas / sentence ends
    pa = [0.12 if t_.endswith(',') else 0.22 if re.search(r'[.?!]$', t_) and t_ is not toks[-1] else 0 for t_ in toks]
    sp = (b - a) - sum(pa); 
    for tk, wi, p in zip(toks, w, pa):
        d = sp * wi / tot; out.append({'w': tk, 'line': i, 's': round(t, 3), 'e': round(t + d * 0.92, 3)}); t += d + p
(P/'data/words.json').write_text(json.dumps(out, indent=1)); print(len(out), 'words')
