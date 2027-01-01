"""Run against an empty, disposable PostgreSQL database only."""
import os
import sys
from pathlib import Path
from uuid import uuid4
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.index import app, service, urls

def client(index):
    return TestClient(app, base_url=urls[index])

shop = client(1)
assert shop.get('/api/retailer/products').status_code == 200
assert client(2).post('/api/manufacturer/coverage', json=dict(serial_number='OA14-HYD-26031',
    purchased_on='2026-03-12',issue='display_fault')).status_code == 200
assert shop.get('/api/shop/catalog', headers={'Origin': urls[0]}).headers['access-control-allow-origin']==urls[0]
credentials = dict(handle='tester',password=uuid4().hex)
token = shop.post('/api/shop/account/register',json=credentials).json()['token']
headers = {'Authorization':'Bearer '+token}
cart = shop.put('/api/shop/cart',json={'sku':'wired','qty':1},headers=headers).json()
assert cart['total']==649
service.cache_clear()
assert shop.post('/api/shop/account/login',json=credentials).status_code==200
assert shop.get('/api/shop/cart',headers=headers).json()['total']==649
order = dict(revision=cart['revision'],location='Madhapur',slot='10 am – 1 pm')
assert shop.post('/api/shop/checkout',json=order,headers=headers).json()['orders'][0]['total']==649
assert shop.post('/api/shop/checkout',json=order,headers=headers).status_code==409
request = dict(model='Orbit Pro 16', issue='display_fault', covered=False)
ref=str(uuid4())
quotes=[]
for i in range(3,7):
    provider=client(i)
    quote=provider.post('/api/quote',json=request).json()
    quotes.append(quote['amount'])
    url='/api/bookings/'+ref
    assert provider.get(url).status_code==404
    reservation=dict(reference=ref,request=request,amount=quote['amount'],slot=quote['slots'][0],approved=True)
    confirmation=provider.post('/api/bookings',json=reservation).json()['confirmation']
    service.cache_clear()
    assert provider.get(url).json()['confirmation']==confirmation
    assert provider.post(url+'/cancel',json=dict(confirmation=confirmation,approved=True)).status_code==200
assert quotes[-1]+quotes[-2]==1999
assert TestClient(app).get('/api/shop/catalog').status_code==404
print('Seven origins, isolated bookings and persisted cart verified')
