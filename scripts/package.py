"""Bundle local sources and builds without installed packages or user records."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root=Path(__file__).resolve().parents[1]
skip={'.git','.venv','node_modules','.pytest_cache','__pycache__','.DS_Store','data','.gitkeep','.vscode'}
target=root/'ResolveNet.zip'
with ZipFile(target,'w',ZIP_DEFLATED) as bundle:
    for folder in ['.github','backend','scripts','docs','sites','shared','tests']:
        for f in sorted((root/folder).rglob('*')):
            rel=f.relative_to(root)
            if skip.intersection(rel.parts) or not f.is_file() or f.is_symlink():
                continue
            if f.name.startswith('.env') or '.sqlite' in f.name or f.suffix in {'.db','.pyc','.key','.pem','.log'}:
                continue
            bundle.write(f,Path('ResolveNet')/rel)
    for name in ['README.md','Start-ResolveNet.command','start.sh','Dockerfile','.dockerignore','compose.yaml','render.yaml','.gitignore']:
        bundle.write(root/name,'ResolveNet/'+name)
with ZipFile(target) as bundle:
    assert bundle.testzip() is None
    print(target, len(bundle.namelist()),target.stat().st_size)
