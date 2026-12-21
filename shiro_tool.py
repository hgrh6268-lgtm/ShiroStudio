"""Shiro v1 archive tool. No third party modules or editor required."""
import argparse, json, pathlib, zipfile, struct, subprocess, tempfile
Path=pathlib.Path
limits={'model.json':4<<20,'mesh.bin':32<<20,'texture.png':64<<20}

def check(files):
    spec=json.loads(files['model.json'].decode('utf-8'))
    if (spec['format'],spec['version'])!=('shiro',1):raise ValueError('Unsupported Shiro version')
    if not 0<len(spec['layers'])<=1024:raise ValueError('Invalid layer count')
    if len(files['mesh.bin'])%4:raise ValueError('Bad float alignment')
    tex=files['texture.png']
    if tex[:8]!=b'\x89PNG\r\n\x1a\n' or max(struct.unpack('>II',tex[16:24]))>8192:raise ValueError('Invalid texture')
    print('Layers',len(spec['layers']),'Parameters',len(spec['parameters']),'Springs',len(spec.get('springs',[])))

def read(src):
    with zipfile.ZipFile(src) as z:
        if len(z.namelist())!=3 or set(z.namelist())!=set(limits):raise ValueError('Expected three files')
        if not all(0<z.getinfo(n).file_size<=limit for n,limit in limits.items()):raise ValueError('Bad entry size')
        files={n:z.read(n) for n in limits}
    check(files)
    return files

def unpack(files,dest):
    dest.mkdir()
    for n,b in files.items():
        if n=='model.json':b=json.dumps(json.loads(b),ensure_ascii=False,indent=2).encode()
        (dest/n).write_bytes(b)

def pack(src,dest):
    files={}
    for n,limit in limits.items():
        path=src/n
        if not 0<path.stat().st_size<=limit or path.is_symlink():raise ValueError(n)
        files[n]=path.read_bytes()
    check(files)
    with zipfile.ZipFile(dest,'x') as z:
        for n,b in files.items():z.writestr(zipfile.ZipInfo(n),b,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('action',choices=['unpack','pack','test'])
    p.add_argument('source',type=Path)
    p.add_argument('target',type=Path,nargs='?')
    a=p.parse_args()
    if a.action!='test' and not a.target:p.error('target required')
    if a.action=='unpack':unpack(read(a.source),a.target)
    elif a.action=='pack':pack(a.source,a.target)
    else:
        with tempfile.TemporaryDirectory() as td:
            d=Path(td)/'model'
            unpack(read(a.source),d)
            subprocess.run(['node',str(Path(__file__).with_name('check.cjs')),str(d)],check=True)
