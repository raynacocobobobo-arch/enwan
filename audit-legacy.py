import pathlib, hashlib, json, re
from PIL import Image, ImageOps
import numpy as np
from scipy.fft import dctn
from scipy.spatial.distance import cdist
from skimage.metrics import structural_similarity as ssim

old=pathlib.Path("source/wedding/shotlist/assets/references/legacy")
new=pathlib.Path("assets/references/reviewed")
a=sorted(old.glob("*/f/*.jpg"))
b=sorted(x for x in new.iterdir() if x.is_file())
def gitsha(p):
    x=p.read_bytes()
    return hashlib.sha1(("blob "+str(len(x))+"\0").encode()+x).hexdigest()
fingerprint=hashlib.sha256("\n".join(f"{p.relative_to(old).as_posix()} {gitsha(p)}" for p in a).encode()).hexdigest()
assert fingerprint=="c2102caca451c33162f5e6a28a0950a68ca77739f3cb68f885703dbee5459794",fingerprint
manifest=json.loads(pathlib.Path("reviewed-release.json").read_text())
published={pathlib.Path(x["path"]).name for x in manifest}
def extract(p):
    with Image.open(p) as raw:
        im=ImageOps.exif_transpose(raw).convert("RGB")
        g=im.convert("L")
        z=np.asarray(g.resize((32,32),Image.Resampling.LANCZOS),dtype=np.float32)
        f=dctn(z,norm="ortho")[:8,:8].flatten()[1:]
        ph=f>np.median(f)
        d=np.asarray(g.resize((9,8),Image.Resampling.LANCZOS))
        dh=(d[:,1:]>d[:,:-1]).flatten()
        rgb=np.asarray(im.resize((96,96),Image.Resampling.LANCZOS),dtype=np.float32)/255
        return ph,dh,rgb,im.size
aa=[extract(p) for p in a]; bb=[extract(p) for p in b]
pdist=cdist(np.stack([x[0] for x in aa]),np.stack([x[0] for x in bb]),"hamming")*63
ddist=cdist(np.stack([x[1] for x in aa]),np.stack([x[1] for x in bb]),"hamming")*64
rows=[]
for i,p in enumerate(a):
    # Check nearest perceptual candidates plus all close hashes. Pixel SSIM is a conservative second stage.
    order=set(np.argsort(pdist[i]+ddist[i])[:20].tolist())
    order.update(np.where((pdist[i]<=14)&(ddist[i]<=18))[0].tolist())
    candidates=[]
    for j in order:
        score=float(ssim(aa[i][2],bb[j][2],channel_axis=2,data_range=1))
        error=float(np.abs(aa[i][2]-bb[j][2]).mean())
        candidates.append((score,-error,j))
    score,neg,j=max(candidates)
    ph=int(round(pdist[i,j]));dh=int(round(ddist[i,j]));err=-neg
    # Very strong match: nearly identical resized pixels. Others need human review, including crops.
    status="strong" if score>=0.88 and err<=0.065 and ph<=10 and dh<=12 else "possible" if score>=0.65 or (ph<=12 and dh<=14) else "no_near_match"
    rows.append({"old":p.relative_to(old).as_posix(),"new":b[j].name,"new_public":b[j].name in published,"status":status,"ssim":round(score,3),"mae":round(err,3),"phash":ph,"dhash":dh,"old_size":aa[i][3],"new_size":bb[j][3]})
from collections import Counter
print("AUDIT_SUMMARY "+json.dumps({"originals":len(a),"current":len(b),"old_zip_verified":True,"counts":dict(Counter(x["status"] for x in rows)),"strong_public":sum(x["status"]=="strong" and x["new_public"] for x in rows),"strong_trash":sum(x["status"]=="strong" and not x["new_public"] for x in rows)}))
for x in rows: print("AUDIT_ROW "+json.dumps(x,separators=(",",":")))
