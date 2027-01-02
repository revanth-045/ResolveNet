"""Run the independent demo origins. Ctrl+C stops the whole group."""
from pathlib import Path
import os, subprocess, sys, time, tempfile
from deployment import SERVICES, origins, render, site_path
import uvicorn
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.providers import create
from app.retailer.seed import seed as purchases
from app.manufacturer.service import seed as warranties
from app.main import app as retailer
from app.manufacturer.service import app as manufacturer
from fastapi import FastAPI

SITES=Path(__file__).resolve().parents[1]/'sites'
PUBLIC=os.getenv('RESOLVE_ORIGINS','')
URLS=origins(PUBLIC)


def make_site(key):
    if key=='retailer':
        purchases()
        app=retailer
    elif key=='manufacturer':
        warranties()
        app=manufacturer
    elif key=='resolvenet':
        app=FastAPI()

        @app.get('/health')
        def health():
            return {'status':'ok'}
    else:
        app=create(key)
        app.add_middleware(CORSMiddleware,allow_origins=[URLS[0]],
                           allow_methods=['GET','POST'],allow_headers=['Content-Type'])

    @app.middleware('http')
    async def headers(request, call_next):
        response=await call_next(request)
        path=request.url.path
        if path in ['/agent-manifest.json','/links.json','/'+key+'.network.json']:
            response.headers['Access-Control-Allow-Origin']='*'
        if path.startswith('/api/'):
            response.headers['Cache-Control']='no-store'
        return response

    folder=site_path(SITES,key)
    if PUBLIC:
        app.state.assets=tempfile.TemporaryDirectory(prefix='resolve-')
        folder=Path(app.state.assets.name)/key
        render(SITES,key,folder,URLS)
    if not PUBLIC:
        from fastapi.responses import FileResponse

        @app.get("/account.js")
        def account_script():
            return FileResponse(SITES/"account.js")
    app.mount('/', StaticFiles(directory=folder,html=True))
    return app


if __name__ == '__main__':
    if os.getenv('RESOLVE_SITE'):
        key=os.environ['RESOLVE_SITE']
        if key not in SERVICES or not PUBLIC:
            raise ValueError('Set RESOLVE_SITE and RESOLVE_ORIGINS together')
        uvicorn.run(make_site(key),host='0.0.0.0',port=int(os.getenv('PORT','8000')))
    elif len(sys.argv)>1:
        name=sys.argv[1]
        uvicorn.run(make_site(name),host=os.getenv('RESOLVE_BIND','127.0.0.1'),port=3000+SERVICES.index(name),log_level='warning')
    else:
        children=[]
        try:
            for key in SERVICES:
                children.append(subprocess.Popen([sys.executable,__file__,key]))
            print('ResolveNet demo at http://localhost:3000',flush=True)
            while all(p.poll() is None for p in children):
                time.sleep(1)
            sys.exit('A service stopped. Check ports 3000–3006.')
        except KeyboardInterrupt:
            pass
        finally:
            for p in children:
                if p.poll() is None: p.terminate()
            for p in children: p.wait()
