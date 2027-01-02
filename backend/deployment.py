"""Build an isolated static tree for the seven HTTPS demo origins."""

import re
import shutil
from pathlib import Path

SERVICES = ['resolvenet','retailer','manufacturer','east','west','courier','central']
FOLDERS = {'east':'service-center-a','west':'service-center-b','courier':'logistics','central':'service-center-c'}

def origins(spec):
    if not spec:
        return [f'http://localhost:{port}' for port in range(3000,3007)]
    urls=[s.strip().lower() for s in spec.split(',')]
    if len(set(urls))!=7 or len(urls)!=7 or not all(re.fullmatch(r'https://(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}',url) for url in urls):
        raise ValueError('RESOLVE_ORIGINS requires seven unique HTTPS origins, without trailing slashes')
    return urls

def site_path(sites,key):
    return sites/FOLDERS.get(key,key)/('public' if key in FOLDERS else 'dist')

def render(sites,key,target,urls):
    shutil.copytree(site_path(sites,key),target)
    shutil.copyfile(sites/"account.js", target/"account.js")
    for file in target.rglob('*'):
        if not file.is_file() or file.suffix not in {'.js','.html','.json','.hocon'} or 'runtime' in file.relative_to(target).parts:
            continue
        before=file.read_text()
        text=before
        for port,url in enumerate(urls,3000):
            text=text.replace(f'http://localhost:{port}',url).replace(f'localhost:{port}',url[8:])
        if text!=before:
            file.write_text(text)
