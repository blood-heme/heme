"""Loopback-only transport for the HEME editor. Compilation stays in ./heme."""
import argparse
import json
import mimetypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
from urllib.parse import urlsplit
import zipfile

ROOT = Path(__file__).resolve().parents[3]
SITE = ROOT / 'build/webedit/site'
JOBS = ROOT / 'build/webedit/jobs'
LOCK = threading.Lock()
PROJECT_FILE = re.compile(r'project\.heme|Scenes/[1-9][0-9]*-[ab]\.hescene|Resources/library-[ab]\.json')
PUBLIC = {'index.html', 'editor.js', 'editor.wasm', 'sprite.png'}


def compile_project(request, modules):
    target = request['target']
    if target not in ('desktop', 'web', 'all', 'run'):
        raise ValueError('Unknown build target')
    files = request['files']
    manifest = json.loads(files['project.heme'])
    # Never resolve a client-supplied module path on this computer. Only
    # explicit --module archives or the compiler's configured globals qualify.
    for requirement in manifest.get('modules', []):
        key = requirement.get('key')
        if key not in modules:
            raise ValueError(f'Project module {key!r} needs a trusted --module path on the build host.')
        requirement['path'] = str(modules[key])
    files['project.heme'] = json.dumps(manifest)
    if not all(PROJECT_FILE.fullmatch(name) and isinstance(data, str) for name, data in files.items()):
        raise ValueError('Invalid project file')
    JOBS.mkdir(parents=True, exist_ok=True)
    job = Path(tempfile.mkdtemp(prefix='project-', dir=JOBS))
    for name, data in files.items():
        path = job / name
        path.parent.mkdir(exist_ok=True)
        path.write_text(data, encoding='utf-8')
    mode = 'web' if target == 'run' else target
    log = job / 'build.log'
    with log.open('wb') as stream:
        result = subprocess.run([ROOT/'heme', 'build', job, mode], cwd=ROOT,
                                stdout=stream, stderr=subprocess.STDOUT, timeout=600)
    if result.returncode:
        raise ValueError(log.read_text(errors='replace')[-4000:] + f'\nLog: {log}')
    output = job / 'build/project.heme/build'
    artifacts = {}
    prefix = f'/artifacts/{job.name}/'
    if mode in ('desktop', 'all'):
        app = output / 'desktop/scene_player.app'
        subprocess.run(['/usr/bin/ditto', '-c', '-k', '--keepParent', app, job/'desktop.zip'], check=True)
        artifacts['Desktop ZIP'] = prefix+'desktop.zip'
    if mode in ('web', 'all'):
        shutil.make_archive(str(job/'web'), 'zip', output / 'web')
        artifacts['Web ZIP'] = prefix+'web.zip'
        artifacts['Run Web'] = prefix+'index.html'
    return {'directory': str(output), 'artifacts': artifacts}


class Editor(BaseHTTPRequestHandler):
    def allowed(self):
        return self.headers.get('Host') == self.server.authority

    def headers_for(self, status, mime, length):
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(length))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')

    def reply(self, status, value):
        body = json.dumps(value).encode()
        self.headers_for(status, 'application/json', len(body))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.allowed():
            return self.send_error(403)
        name = urlsplit(self.path).path[1:] or 'index.html'
        match = re.fullmatch(r'artifacts/(project-[a-z0-9_]+)/(desktop\.zip|web\.zip|index\.html)', name)
        if name in PUBLIC:
            path = SITE / name
        elif match:
            directory, filename = match.groups()
            path = JOBS / directory / ('build/project.heme/build/web/index.html' if filename=='index.html' else filename)
        else:
            return self.send_error(404)
        if not path.is_file():
            return self.send_error(404)
        self.headers_for(200, mimetypes.guess_type(path)[0] or 'application/octet-stream', path.stat().st_size)
        if match and path.suffix == '.html':
            self.send_header('Content-Security-Policy', 'sandbox allow-scripts')
        elif match:
            self.send_header('Content-Disposition', f'attachment; filename="{path.name}"')
        else:
            self.send_header('X-Frame-Options', 'DENY')
        self.end_headers()
        with path.open('rb') as stream:
            shutil.copyfileobj(stream, self.wfile)

    def do_POST(self):
        if (not self.allowed() or self.path != '/build' or
                self.headers.get('Origin') != 'http://'+self.server.authority or
                self.headers.get('X-HEME-Editor') != '1' or
                self.headers.get_content_type() != 'application/json'):
            return self.send_error(403)
        if not LOCK.acquire(False):
            return self.reply(409, {'error': 'Another build is running.'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if size <= 0:
                raise ValueError('Missing project')
            request = json.loads(self.rfile.read(size))
            result = compile_project(request, self.server.modules)
        except (ValueError, TypeError, KeyError, AttributeError, OSError, subprocess.SubprocessError) as error:
            return self.reply(400, {'error': str(error)})
        finally:
            LOCK.release()
        self.reply(200, result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8147)
    parser.add_argument('--module', type=Path, action='append', default=[])
    args = parser.parse_args()
    modules = {}
    for path in args.module:
        with zipfile.ZipFile(path) as archive:
            key = json.loads(archive.read('module.json'))['id']
            modules[key] = path.resolve()
    with ThreadingHTTPServer(('127.0.0.1', args.port), Editor) as server:
        server.modules = modules
        server.authority = f'127.0.0.1:{server.server_port}'
        print('HEME Editor: http://'+server.authority+'/', flush=True)
        server.serve_forever()
