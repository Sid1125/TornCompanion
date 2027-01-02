"""Create a reproducible unpacked-extension ZIP from the production build.
Usage: python scripts/release-zip.py /path/to/TornCompanion-<version>.zip
The archive includes only manifest, runtime scripts, workspace and assets.
"""
import hashlib,json,pathlib,sys,zipfile
root=pathlib.Path(__file__).resolve().parents[1]
dist=root/"dist"
target=pathlib.Path(sys.argv[1]).resolve()
manifest=json.loads((dist/"manifest.json").read_text())
assert manifest["manifest_version"]==3
files=sorted(p for p in dist.rglob("*") if p.is_file())
required={"manifest.json","content.js","worker.js","index.html"}
names={p.relative_to(dist).as_posix() for p in files}
assert required<=names
for p in files:
    rel=p.relative_to(dist).as_posix()
    assert not p.is_symlink() and (rel in required or (rel.startswith("assets/") and p.suffix in {".js",".css",".png",".svg",".woff2"}) or (rel.startswith("icons/") and p.suffix in {".png",".svg"})) , rel
target.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(target,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
    for p in files:
        zi=zipfile.ZipInfo(p.relative_to(dist).as_posix(),date_time=(2020,1,1,0,0,0))
        zi.create_system=3;zi.external_attr=0o100644<<16;zi.compress_type=zipfile.ZIP_DEFLATED
        archive.writestr(zi,p.read_bytes(),compresslevel=9)
with zipfile.ZipFile(target) as archive:
    assert archive.testzip() is None and set(archive.namelist())==names
    assert json.loads(archive.read("manifest.json"))==manifest
    assert all(archive.read(p.relative_to(dist).as_posix())==p.read_bytes() for p in files)
print(f"{manifest['version_name']}: {len(files)} files, {target.stat().st_size} bytes, SHA-256 {hashlib.sha256(target.read_bytes()).hexdigest()}")
