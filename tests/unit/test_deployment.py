import json
from pathlib import Path
import pytest
from deployment import origins, render, SERVICES

def test_reject_partial_or_insecure_config():
    for bad in ['https://one.example', ','.join(['https://same.example']*7), ','.join(origins(''))]:
        with pytest.raises(ValueError):
            origins(bad)

def test_public_bundle(tmp_path):
    sites=Path(__file__).resolve().parents[2]/'sites'
    urls=origins(','.join(f'https://{site}.example' for site in SERVICES))
    for site in SERVICES:
        render(sites,site,tmp_path/site,urls)
        assert "/account.js" in (tmp_path/site/"index.html").read_text()
        assert urls[1] in (tmp_path/site/"account.js").read_text()
        m=json.loads((tmp_path/site/'agent-manifest.json').read_text())
        assert m['networks'][0]['name']==site
        assert 'localhost:30' not in json.dumps(m)
    assert urls[6] in (tmp_path/'resolvenet/directory.js').read_text()
    assert urls[0] in (tmp_path/'west/bridge/bridge-actions.js').read_text()
    assert urls[2] in (tmp_path/'retailer/warranty-demo.js').read_text()
