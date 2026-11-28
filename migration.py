import pathlib, json, re, shutil, hashlib
src=pathlib.Path("source/wedding/shotlist")
dst=pathlib.Path(".")
def blob(p):
    b=p.read_bytes()
    return hashlib.sha1(("blob "+str(len(b))+"\0").encode()+b).hexdigest()
def copy(path):
    f=src/path
    t=dst/path
    t.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(f,t)
index=json.loads((src/"reviews/index.json").read_text())
rows=[]
for path in index["files"]:
    rows.extend(json.loads((src/path).read_text()))
    copy(path)
data=json.loads((src/"data.js").read_text().strip().removeprefix("window.ENWAN_DATA = ").removesuffix(";"))
manifest=json.loads((src/"reviewed-release.json").read_text())
assert len(rows)==len({r["source_key"] for r in rows})
paths=set()
for r in rows:
    p=r.get("path")
    if r.get("purged_at"):
        assert not p and not r.get("git_blob"),r["source_key"]
        continue
    if not p:
        assert r["review_status"]!="approved",r["source_key"]
        continue
    assert re.fullmatch(r"assets/references/reviewed/[WRU][a-f0-9]+\.(jpeg|png|webp|gif)",p),p
    f=src/p
    assert f.is_file() and blob(f)==r["git_blob"],p
    assert hashlib.sha256(f.read_bytes()).hexdigest()==r["sha256"],p
    if r.get("file_size") is not None:
        assert f.stat().st_size==r["file_size"],p
    copy(p); paths.add(p)
assert all(m["path"] in paths for m in manifest)
assert all(p in paths for c in data["cards"] for p in c.get("images",[]))
for p in ["data.js","reviewed-release.json","index.html","app.js","style.css","icon.svg","manifest.webmanifest","sw.js","admin.css","legacy-source/bride.json","legacy-source/groom.json"]:
    copy(p)
# Retain only current review records; historical supplemental audit is metadata, not photos.
for p in index.get("supplemental_reviews",[]):
    if isinstance(p,dict) and p.get("file"): copy(p["file"])
index["canonical"]="raynacocobobobo-arch/enwan:main"
(dst/"reviews/index.json").write_text(json.dumps(index,ensure_ascii=False,indent=2)+"\n")
(dst/".nojekyll").touch()
report={"source_commit":"64b247a380eb9bf9857b66ea7fd44b8466f0cb0b","records":len(rows),"photos":len(paths),"published":len(manifest),"recycle_bin":sum(r["review_status"]=="excluded" and not r.get("purged_at") and bool(r.get("path")) for r in rows),"purged":sum(bool(r.get("purged_at")) for r in rows),"cards":len(data["cards"]),"sha256_verified":len(paths)}
(dst/"migration-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
print(report)
