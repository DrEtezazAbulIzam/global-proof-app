"""Stand-in for the language model server (OpenAI-style API) used by the end-to-end tests: fixed, fast answers."""
import json, re
from http.server import BaseHTTPRequestHandler, HTTPServer
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def _send(self,o):
        b=json.dumps(o).encode(); self.send_response(200); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self): self._send({"data":[{"id":"fake"}]})
    def do_POST(self):
        import time; time.sleep(1.2)
        body=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        sysm=body['messages'][0]['content']; user=body['messages'][1]['content']
        if 'copy editor' in sysm and 'MEDIUM edit' not in sysm:
            items=re.findall(r'\[(\d+)\] Sentence:.*?Flagged: "(.*?)"', user, re.S)
            ans={"verdicts":[{"n":int(n),"error": p not in ('tumour','behaviour','co-morbidities')} for n,p in items]}
        elif 'MEDIUM edit' in sysm:
            import re as _re
            m=_re.search(r'\[1\] ([^.]{20,200}\.)', user)
            ans={"flags":[{"n":1,"original":m.group(1),"suggestion":m.group(1).replace(' the ',' this '),"explanation":"Unclear reference."}]} if m else {"flags":[]}
        elif 'structural' in sysm: ans={"issues":[]}
        elif 'stylistic' in sysm: ans={"issues":[]}
        else: ans={"errors":[]}
        self._send({"choices":[{"message":{"content":json.dumps(ans)}}]})
HTTPServer(('127.0.0.1',8099),H).serve_forever()
