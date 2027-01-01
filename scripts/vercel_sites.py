"""Generate Vercel host rewrites and build the seven static site trees."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'backend'))
from deployment import SERVICES, render

hosts = {name:f'rn045-{name}-a71c.vercel.app' for name in SERVICES}
urls = ['https://'+host for host in hosts.values()]
rules = [{"source":"/api/:path*","destination":"/api/index"},
         {"source":"/health","destination":"/api/index"}]
for service, host in hosts.items():
    match = [{"type":"host","value":host}]
    rules.append(dict(source="/", has=match, destination=f"/{service}/index.html"))
    rules.append(dict(source="/:path+", has=match, destination=f"/{service}/:path+"))

config = dict(framework=None, buildCommand='sh scripts/build.sh && python3 scripts/vercel_sites.py',
              installCommand='echo Site dependencies installed by build.sh',
              outputDirectory='dist',regions=['sin1'],
              functions={'api/index.py':{'includeFiles':'backend/{app/**,deployment.py}','excludeFiles':'sites/**'}},
              headers=[
                  dict(source='/api/:path*',headers=[dict(key='Cache-Control',value='no-store')]),
                  dict(source='/:file(.*\\.json)',headers=[dict(key='Access-Control-Allow-Origin',value='*')])],
              rewrites=rules)
if __name__ == '__main__':
    path = ROOT/'vercel.json'
    if '--configure' in sys.argv:
        path.write_text(json.dumps(config,indent=2)+'\n')
    elif '--check' in sys.argv:
        assert json.loads(path.read_text())==config
    else:
        for service in SERVICES:
            target = ROOT/'dist'/service
            render(ROOT/'sites', service, target, urls)
            assert (target/'index.html').is_file()
            manifest=json.loads((target/'agent-manifest.json').read_text())
            assert manifest['networks'][0]['name']==service
            assert all(peer in urls for peer in manifest['allowed_peers'])
