# Local QA tooling, never a deployed application/API server.
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, unquote
import json, os
ROOT=Path(__file__).resolve().parents[3]
DIST=ROOT/'dist'
CSP="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  path=unquote(urlsplit(self.path).path)
  qa={'/__qa/':ROOT/'tests/manual/public-site/index.html','/__qa/site.js':ROOT/'tests/manual/public-site/site.js','/__qa/workspace.html':ROOT/'tests/manual/public-site/workspace.html','/__qa/workspace.js':ROOT/'tests/manual/public-site/workspace.js','/__qa/axe.min.js':ROOT/'node_modules/axe-core/axe.min.js'}
  target=qa.get(path)
  status=200
  if target is None:
   target=(DIST/path.lstrip('/')).resolve()
   if not target.is_relative_to(DIST.resolve()):self.send_error(404);return
   if path.rstrip('/') in ['', '/about','/privacy','/terms','/help']:target=DIST/'index.html'
   elif not target.is_file():target=DIST/'404.html';status=404
  data=target.read_bytes();self.send_response(status);self.send_header('Content-Type',self.guess_type(str(target)));self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def do_POST(self):
  if self.path!='/__evidence':self.send_error(404);return
  size=int(self.headers.get('Content-Length','0'))
  if not 0<size<=2000000:self.send_error(413);return
  data=json.loads(self.rfile.read(size));(ROOT/('evidence/'+os.environ.get('BRIEFREADY_QA_REPORT','browser-results.json'))).write_text(json.dumps(data,indent=2)+'\n');self.send_response(200);self.end_headers();self.wfile.write(b'saved')
 def end_headers(self):
  self.send_header('Content-Security-Policy',CSP);self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.send_header('Permissions-Policy','camera=(), microphone=(self), geolocation=()');super().end_headers()
ThreadingHTTPServer(('0.0.0.0',int(os.environ.get('BRIEFREADY_QA_PORT','4202'))),Handler).serve_forever()
