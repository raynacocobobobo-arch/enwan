import pathlib as P, json, hashlib, re, shutil
from PIL import Image
from collections import Counter, defaultdict
root=P.Path(".")
def read(p): return json.loads(P.Path(p).read_text())
def write(p,v): P.Path(p).write_text(json.dumps(v,ensure_ascii=False,indent=2)+"\n")
def blob(b): return hashlib.sha1(("blob "+str(len(b))+"\0").encode()+b).hexdigest()
def digest(b): return hashlib.sha256(b).hexdigest()
old=P.Path("source/wedding/shotlist/assets/references/legacy")
files=sorted(old.glob("*/f/*.jpg"))
assert len(files)==188
assert digest("\n".join(f"{p.relative_to(old).as_posix()} {blob(p.read_bytes())}" for p in files).encode())=="c2102caca451c33162f5e6a28a0950a68ca77739f3cb68f885703dbee5459794"
d=json.loads(P.Path("data.js").read_text().strip().removeprefix("window.ENWAN_DATA = ").removesuffix(";"))
idx=read("reviews/index.json")
groups={p:read(p) for p in idx["files"]}
rows=[r for rs in groups.values() for r in rs]
prior_hash={r["sha256"]:r for r in rows}
prior_ids={r["source_key"] for r in rows}
published=read("reviewed-release.json")
assert len(d["cards"])==35 and len(published)==144 and len(rows)==1492
oldcards=json.dumps(d["cards"],ensure_ascii=False)
oldstages=json.dumps(d["stages"],ensure_ascii=False)
refs=defaultdict(list)
gmap={g["id"]:g for g in d["flow_layout"]["groups"]}
principles=[]
for side,expected in [("groom","5eb885e4807890b1e95db716d8d2766407c24c5c6b179e9eb28e24606636bb6e"),("bride","865e78ec852e1542ad1f9d5771724829399988c266adb8cb9982061e94342807")]:
    s=read("legacy-source/"+side+".json")
    assert digest(json.dumps(s,ensure_ascii=False,separators=(",",":")).encode())==expected
    for g in s["segs"]:
        gid=f"G-L-{side}-{g['n']}"
        m=gmap[gid];m.update(title=g["title"],spec=g["spec"],tip=g["tip"])
        m["original_reference_count"]=len(g["imgs"])
        for n in g["imgs"]: refs[(side,n)].append((gid,g["title"]))
    principles.append({"side":side,"source":s["source"],"items":s["principles"]})
d["flow_layout"]["principles"]=principles
d["version"]="7.4"
added=[];skipped=[]
for p in files:
    side=p.relative_to(old).parts[0];n=int(p.stem);b=p.read_bytes();h=digest(b);key="U"+h[:24]
    if h in prior_hash:
        skipped.append({"legacy":f"{side}/f/{p.name}","source_key":prior_hash[h]["source_key"],"reason":"purged" if prior_hash[h].get("purged_at") else "existing"})
        continue
    assert key not in prior_ids
    with Image.open(p) as im:
        assert im.format=="JPEG";im.verify()
    with Image.open(p) as im: w,ht=im.size
    rel=f"assets/references/reviewed/{key}.jpeg"
    assert not P.Path(rel).exists()
    P.Path(rel).write_bytes(b)
    links=refs[(side,n)]
    label="男方" if side=="groom" else "女方"
    name=" / ".join(dict.fromkeys(t for _,t in links)) or "原版未分组参考"
    r={"source_key":key,"source_refs":[f"legacy/{side}/f/{p.name}"]+[g for g,_ in links],"source_document":"最早婚礼拍摄手册源码","source_group":label+" · "+name,"source_order":n,"sha256":h,"mime_type":"image/jpeg","file_size":len(b),"width":w,"height":ht,"path":rel,"git_blob":blob(b),"storage_path":rel,"visual_description":label+" · "+name+" · 原图 "+str(n),"match_reason":"原版独立参考图，补录至回收站，待人工确认动作卡归属","match_type":"reference","assigned_card_id":None,"last_card_id":None,"review_status":"excluded","review_notes":"原版源文件逐字节校验；当前图像视觉比对无近似匹配；未匹配现有删除记录的SHA-256。非正式发布图。","sort_order":n}
    groups["reviews/uploads.json"].append(r);prior_hash[h]=r;prior_ids.add(key);added.append(r)
assert len(added)+len(skipped)==188
assert json.dumps(d["cards"],ensure_ascii=False)==oldcards
assert json.dumps(d["stages"],ensure_ascii=False)==oldstages
write("reviews/uploads.json",groups["reviews/uploads.json"])
idx["counts"]["user_uploads"]=len(groups["reviews/uploads.json"])
idx["note"]="原始1482条审查记录完整保留；补充记录含旧版参考图回收站补录。"
write("reviews/index.json",idx)
P.Path("data.js").write_text("window.ENWAN_DATA = "+json.dumps(d,ensure_ascii=False,indent=2)+";\n")
newrows=[r for rs in groups.values() for r in rs]
assert len({r["sha256"] for r in newrows})==len(newrows)
assert len({r["source_key"] for r in newrows})==len(newrows)
assert all(not r.get("path") for r in newrows if r.get("purged_at"))
expected={r["path"] for r in newrows if r.get("path") and not r.get("purged_at")}
actual={str(p) for p in P.Path("assets/references/reviewed").iterdir() if p.is_file()}
assert actual==expected
assert all(digest(P.Path(r["path"]).read_bytes())==r["sha256"] for r in newrows if r.get("path"))
assert len(gmap)==61 and sum(bool(g["spec"]) for g in gmap.values())==61 and sum(bool(g["tip"]) for g in gmap.values())==29
report={"source_commit":"64b247a380eb9bf9857b66ea7fd44b8466f0cb0b","base_commit":"53ebcae0802e10874ae2113028da0558cbc06410","cards":len(d["cards"]),"tasks":sum(len(s["items"]) for s in d["stages"]),"original_groups":len(gmap),"specs":61,"tips":29,"principles":sum(len(x["items"]) for x in principles),"original_reference_links":sum(len(v) for v in refs.values()),"legacy_images":len(files),"imported":len(added),"skipped":skipped,"published":len(published),"total_images":len(actual),"trash":sum(r["review_status"]=="excluded" and not r.get("purged_at") and bool(r.get("path")) for r in newrows),"purged":sum(bool(r.get("purged_at")) for r in newrows)}
write("legacy-restoration-report.json",report)
print("RESTORE_REPORT "+json.dumps(report,ensure_ascii=False))
