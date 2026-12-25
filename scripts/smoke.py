"""Check startup, discovery and read-only API behavior of a running demo."""
import json
from urllib.request import urlopen, Request

for port, network in enumerate(['resolvenet','retailer','manufacturer','east','west','courier','central'],3000):
    base = f'http://localhost:{port}/'
    with urlopen(base, timeout=8) as page:
        assert b'<html' in page.read()
    with urlopen(Request(base+'agent-manifest.json',headers={'Origin':'http://localhost:3000'}), timeout=8) as r:
        assert r.headers['Access-Control-Allow-Origin']=='*'
        entry=json.load(r)['networks'][0]
        assert entry['name']==network
    with urlopen(base+entry['hocon'],timeout=8) as r:
        assert entry['front_man'] in [a['name'] for a in json.load(r)['tools']]
    with urlopen(base+'runtime/index.js',timeout=8) as r:
        assert b'function boot' in r.read()
    print(network,'OK')
