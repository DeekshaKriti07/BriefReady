from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import os
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[3];QA=Path(__file__).parent;DIST=ROOT/'dist'
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  url=urlsplit(self.path);path=url.path
  target={'/__motion/':QA/'index.html','/__motion/verify.js':QA/'verify.js','/__motion/media.js':QA/'media.js','/__motion/axe.min.js':ROOT/'node_modules/axe-core/axe.min.js'}.get(path)
  code=200
  if target is None:
   target=(DIST/path.lstrip('/')).resolve()
   if not target.is_relative_to(DIST.resolve()):self.send_error(404);return
   if path in ['/','/about','/privacy','/terms','/help']:target=DIST/'index.html'
   elif not target.is_file():target=DIST/'404.html';code=404
  data=target.read_bytes()
  if path=='/' and 'qa-motion=' in url.query:data=data.replace(b'<head>',b'<head><script src="/__motion/media.js"></script>',1)
  self.send_response(code);self.send_header('Content-Type',self.guess_type(str(target)));self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def do_POST(self):
  size=int(self.headers.get('Content-Length','0'))
  if self.path!='/__motion/evidence' or not 0<size<2000000:self.send_error(400);return
  report=ROOT/'evidence/site-motion/browser.json';report.parent.mkdir(parents=True,exist_ok=True);report.write_bytes(self.rfile.read(size));self.send_response(200);self.end_headers();self.wfile.write(b'ok')
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'")
  self.send_header('X-Content-Type-Options','nosniff');super().end_headers()
ThreadingHTTPServer(('0.0.0.0',int(os.environ.get('BRIEFREADY_MOTION_QA_PORT','4211'))),Handler).serve_forever()
