"use strict";
window.ENWAN_DIRECT=function(credential){
if(typeof credential!=="string"||!credential.trim()||/\s/.test(credential))throw Error("请输入有效的 GitHub Token，不要附带空格或其他文字");
"use strict";
function buildRelease(data, groups, index) {
  const cards=data.cards, ids=new Set(cards.map(c=>c.id)), rows=Object.values(groups).flat(), keys=new Set(), hashes=new Set(), paths=new Set(), published=[];
  if(ids.size!==cards.length)throw Error("动作卡编号重复");
  for(const r of rows){
    if(keys.has(r.source_key)||hashes.has(r.sha256))throw Error("图片编号或 SHA-256 重复："+r.source_key);
    keys.add(r.source_key);hashes.add(r.sha256);
    if(!/^[WR]\d{1,4}$|^U[a-f0-9]{24}$/.test(r.source_key)||!/^[a-f0-9]{64}$/.test(r.sha256))throw Error("原图编号或哈希无效");
    if(!["approved","excluded","pending"].includes(r.review_status)||!r.visual_description||!r.match_reason)throw Error("缺少审核依据："+r.source_key);
    if(r.review_status==="excluded"&&r.assigned_card_id!==null)throw Error("排除图仍有归属："+r.source_key);
    if(r.review_status!=="approved")continue;
    if(!ids.has(r.assigned_card_id)||!new RegExp("^assets/references/reviewed/"+r.source_key+"\\.(jpeg|png|webp|gif)$").test(r.path)||!/^[a-f0-9]{40}$/.test(r.git_blob||"")||paths.has(r.path))throw Error("已发布图片记录无效："+r.source_key);
    paths.add(r.path);
    published.push({source_key:r.source_key,sha256:r.sha256,file_size:r.file_size,assigned_card_id:r.assigned_card_id,visual_description:r.visual_description,match_reason:r.match_reason,match_type:r.match_type,path:r.path,git_blob:r.git_blob});
  }
  published.sort((a,b)=>a.source_key.localeCompare(b.source_key,undefined,{numeric:true}));
  for(const c of cards){const order=new Map((c.images||[]).map((p,i)=>[p,i]));const m=published.filter(r=>r.assigned_card_id===c.id).sort((a,b)=>(order.get(a.path)??Infinity)-(order.get(b.path)??Infinity));c.images=m.map(r=>r.path);c.image_notes=m.map(r=>({source:r.source_key,reason:r.match_reason}));c.reference_note=m.length?"已逐图审核的动作参考；影视或广告画面仅作为调度示范。":"";}
  const original=rows.filter(r=>/^[WR]\d+$/.test(r.source_key)), approved=original.filter(r=>r.review_status==="approved").length, excluded=original.filter(r=>r.review_status==="excluded").length,pending=original.filter(r=>r.review_status==="pending").length;
  index.files=Object.keys(groups).sort();index.counts={reviewed:original.length,approved,excluded,pending,unreviewed:1482-original.length,user_uploads:rows.length-original.length};data.reviewed_release={images:published.length,core_cards:cards.filter(c=>c.is_core).length,additional_cards:cards.filter(c=>!c.is_core).length};
  return published;
}

const ROOT="", GH="https://api.github.com/repos/raynacocobobobo-arch/enwan", BRANCH="main";
const phases=v=>v.stages.filter(s=>/^S\d+$/.test(s.id)),flatTasks=v=>v.stages.flatMap(s=>s.items.map(t=>({t,s})));
  function validateTasks(v){const all=flatTasks(v),ids=new Set(all.map(x=>x.t.id)),cardIds=new Set(v.cards.map(c=>c.id));if(ids.size!==all.length)throw Error("拍摄任务编号重复");for(const {t,s} of all){if(!t.title?.trim()||!["必拍","选拍"].includes(t.priority)||!["all","bride","groom"].includes(t.side)||!Array.isArray(t.reference_ids)||new Set(t.reference_ids).size!==t.reference_ids.length||t.reference_ids.some(id=>!cardIds.has(id)))throw Error("无效拍摄任务："+t.id);if(!/^S\d+$/.test(s.id)){if(!phases(v).some(p=>p.id===t.phase_id)||t.parent_id&&!phases(v).some(p=>p.id===t.phase_id&&p.items.some(x=>x.id===t.parent_id)))throw Error("详细拍摄点归属无效："+t.id)}}}

class Fault extends Error { constructor(message,status=400){super(message);this.status=status} }


const hash=async(algo,bytes)=>Array.from(new Uint8Array(await crypto.subtle.digest(algo,bytes)),x=>x.toString(16).padStart(2,"0")).join("");
const decode=s=>Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0));
function text64(s){return new TextDecoder().decode(decode(s))}

async function git(path,method="GET",body){
  const r=await fetch(GH+path,{method,headers:{Authorization:"Bearer "+credential,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,redirect:"error",cache:"no-store"});
  if(!r.ok)throw new Fault("GitHub "+method+" "+path.split("?")[0]+" 失败："+r.status+(r.status===401?"（令牌无效或已过期）":r.status===403||r.status===404?"（检查 enwan 仓库授权、Contents 读写权限及限流）":""),r.status===409||r.status===422?409:r.status);
  return r.json();
}
const validShard=p=>/^reviews\/(?:[WR]\d{4}-\d{4}|uploads)\.json$/.test(p), sha=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const head=async()=> (await git("/git/ref/heads/"+BRANCH)).object.sha;
async function read(path,ref){const r=await git("/contents/"+ROOT+path+"?ref="+encodeURIComponent(ref));if(r.encoding!=="base64"||!r.content)throw new Fault("无法读取 "+path,502);return text64(r.content)}
async function load(h){const [c,raw,idx,man]=await Promise.all([git("/git/commits/"+h),read("data.js",h),read("reviews/index.json",h),read("reviewed-release.json",h)]);const data=JSON.parse(raw.trim().replace(/^window\.ENWAN_DATA\s*=\s*/,"").replace(/;$/,"")),index=JSON.parse(idx),groups={},manifest=JSON.parse(man),map=new Map(manifest.map(r=>[r.source_key,r]));if(!index.files.every(validShard))throw new Fault("审查分片异常",409);for(let i=0;i<index.files.length;i+=9){for(const [p,rs] of await Promise.all(index.files.slice(i,i+9).map(async p=>[p,JSON.parse(await read(p,h))])))groups[p]=rs}
for(const r of Object.values(groups).flat()){if(r.review_status!=="approved")continue;const m=map.get(r.source_key);if(!m||m.sha256!==r.sha256||m.assigned_card_id!==r.assigned_card_id||(m.file_size!=null&&m.file_size!==r.file_size)||(r.path&&r.path!==m.path)||(r.git_blob&&r.git_blob!==m.git_blob))throw new Fault("历史发布记录不一致："+r.source_key,409);r.path=m.path;r.git_blob=m.git_blob}
const before=JSON.stringify(data.cards.map(c=>[c.id,[...c.images].sort()]));const published=buildRelease(data,groups,index);if(before!==JSON.stringify(data.cards.map(c=>[c.id,[...c.images].sort()])))throw new Fault("仓库与审查账本不一致",409);return {head:h,baseTree:c.tree.sha,data,index,groups,published}}
async function reviewedTree(tree){let cur=tree;for(const name of ["assets","references","reviewed"]){const r=await git("/git/trees/"+cur);const x=r.tree.find(t=>t.path===name&&t.type==="tree");if(!x)throw new Fault("原图目录不存在",409);cur=x.sha}const r=await git("/git/trees/"+cur);if(r.truncated)throw new Fault("图片目录读取不完整",409);return new Map(r.tree.map(t=>["assets/references/reviewed/"+t.path,t]))}
function imageKind(b){if(b[0]===255&&b[1]===216&&b[2]===255)return "jpeg";if(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)return "png";const s=new TextDecoder().decode(b.slice(0,12));if(s.startsWith("GIF87a")||s.startsWith("GIF89a"))return "gif";if(s.startsWith("RIFF")&&s.slice(8)==="WEBP")return "webp";return null}
async function upload(p){if(typeof p.content!=="string"||p.content.length>21*1024*1024||p.content.length<8)throw new Fault("图片大小不合法");let b;try{b=decode(p.content)}catch{throw new Fault("图片编码无效")}if(b.length>15*1024*1024||!imageKind(b))throw new Fault("只接受不超过15MB的图片");const out=await git("/git/blobs","POST",{content:p.content,encoding:"base64"});return {sha:out.sha}}
async function saveDirectory(p){if(!sha(p.head)||p.head!==await head())throw new Fault("仓库已更新，未覆盖现有内容。请重新读取后再调整目录。",409);const [raw,c]=await Promise.all([read("data.js",p.head),git("/git/commits/"+p.head)]);const data=JSON.parse(raw.trim().replace(/^window\.ENWAN_DATA\s*=\s*/,"").replace(/;$/,""));window.ENWAN_DIRECTORY.applyDraft(data,p.draft);validateTasks(data);const tree=await git("/git/trees","POST",{base_tree:c.tree.sha,tree:[{path:ROOT+"data.js",mode:"100644",type:"blob",content:"window.ENWAN_DATA = "+JSON.stringify(data,null,2)+";\n"}]});const commit=await git("/git/commits","POST",{message:"Update shooting directory structure only",tree:tree.sha,parents:[p.head]});if(await head()!==p.head)throw new Fault("仓库已更新，未覆盖现有内容",409);await git("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false});return {head:commit.sha,baseTree:tree.sha,data}}
async function save(p){if(!sha(p.head)||p.head!==await head())throw new Fault("仓库有新更新，请重新读取后重试",409);const prev=await load(p.head),data=p.data,groups=p.groups;if(!data||!Array.isArray(data.cards)||!Array.isArray(data.stages)||!groups||typeof groups!=="object")throw new Fault("保存内容无效");const keys=Object.keys(groups);if(!keys.every(validShard)||!Object.keys(prev.groups).every(k=>keys.includes(k))||keys.some(k=>!Object.hasOwn(prev.groups,k)&&k!=="reviews/uploads.json"))throw new Fault("审查分片不可删除或任意新增");validateTasks(data);const cats=new Set(data.reference_categories||[]);if(data.cards.some(c=>!/^A\d+$/.test(c.id)||!c.title?.trim()||!c.prompt?.trim()||!c.camera?.trim()||!cats.has(c.category)))throw new Fault("动作卡内容不完整");const prior=new Map(Object.entries(prev.groups).flatMap(([k,rs])=>rs.map(r=>[r.source_key,{k,r}]))),next=new Map();
for(const [k,rs] of Object.entries(groups)){if(!Array.isArray(rs))throw new Fault("审查分片内容无效");for(const r of rs){if(next.has(r.source_key))throw new Fault("图片编号重复");next.set(r.source_key,{k,r});const old=prior.get(r.source_key);if(old){if(old.r.purged_at&&(r.purged_at!==old.r.purged_at||r.review_status!=="excluded"||r.path||r.git_blob||r.storage_path||r.thumbnail_path))throw new Fault("原图已彻底删除："+r.source_key,409);if(old.k!==k||old.r.sha256!==r.sha256||old.r.file_size!==r.file_size||old.r.path!==r.path||old.r.git_blob!==r.git_blob)throw new Fault("不得更改原始图片身份："+r.source_key)}else if(k!=="reviews/uploads.json"||!/^U[a-f0-9]{24}$/.test(r.source_key)||r.source_key!=="U"+r.sha256.slice(0,24)||r.review_status!=="approved")throw new Fault("新增图片记录无效")}}
if([...prior.keys()].some(k=>!next.has(k)))throw new Fault("禁止删除历史审查记录");const index=prev.index,manifest=buildRelease(data,groups,index),fileMap=await reviewedTree(prev.baseTree),newEntries=[];
for(const r of manifest){const existing=fileMap.get(r.path);if(existing){if(existing.type!=="blob"||existing.sha!==r.git_blob||(r.file_size!=null&&existing.size!=null&&existing.size!==r.file_size))throw new Fault("原图校验失败："+r.source_key,409)}else{if(prior.has(r.source_key))throw new Fault("原图不存在："+r.source_key,409);const blob=await git("/git/blobs/"+r.git_blob);if(blob.encoding!=="base64"||blob.size!==r.file_size||blob.size>15*1024*1024)throw new Fault("新图大小校验失败");const b=decode(blob.content);if(await hash("SHA-256",b)!==r.sha256||imageKind(b)!==r.path.split(".").pop())throw new Fault("新图内容校验失败");newEntries.push({path:ROOT+r.path,mode:"100644",type:"blob",sha:r.git_blob})}}
const contents={"data.js":"window.ENWAN_DATA = "+JSON.stringify(data,null,2)+";\n","reviewed-release.json":JSON.stringify(manifest,null,2)+"\n","reviews/index.json":JSON.stringify(index,null,2)+"\n"};for(const [k,rs] of Object.entries(groups))if(JSON.stringify(rs)!==JSON.stringify(prev.groups[k]))contents[k]="[\n"+rs.map(r=>JSON.stringify(r)).join(",\n")+"\n]\n";
// Hydrated prior records may be absent on disk; always persist the full ledger to preserve recoverability.
for(const [k,rs] of Object.entries(groups))contents[k]="[\n"+rs.map(r=>JSON.stringify(r)).join(",\n")+"\n]\n";
const entries=Object.entries(contents).map(([path,content])=>({path:ROOT+path,mode:"100644",type:"blob",content})).concat(newEntries);const tree=await git("/git/trees","POST",{base_tree:prev.baseTree,tree:entries});const commit=await git("/git/commits","POST",{message:"Update ENWAN wedding reference library via admin",tree:tree.sha,parents:[p.head]});if(await head()!==p.head)throw new Fault("检测到并发更新，未覆盖现有版本",409);await git("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false});return {head:commit.sha,baseTree:tree.sha}}

async function photoChange(p) {
  const source=p.source,card=p.card,path=p.path;
  if(typeof source!=="string"||!/^(?:[WR]\d{1,4}|U[a-f0-9]{24})$/.test(source)||typeof card!=="string"||!/^A\d+$/.test(card)||typeof path!=="string"||!new RegExp("^assets/references/reviewed/"+source+"\\.(jpeg|png|webp|gif)$").test(path))throw new Fault("照片标识无效");
  for(let attempt=0;attempt<2;attempt++){
    const h=await head(),v=await load(h),{data,index,groups}=v;
    const found=Object.entries(groups).find(([k,rs])=>rs.some(r=>r.source_key===source));
    if(!found)throw new Fault("照片不存在",404);
    const [shard,rs]=found,r=rs.find(x=>x.source_key===source),c=data.cards.find(x=>x.id===card);
    if(!c||r.path!==path)throw new Fault("照片归属或路径已变化，请重新读取",409);
    if(p.action==="delete_photo"){
      if(r.review_status==="excluded"&&r.last_card_id===card&&r.enwan_removed_reason){return {...v,already:true}}
      if(r.review_status!=="approved"||r.assigned_card_id!==card)throw new Fault("照片已移动或移除，请重新读取",409);
      r.enwan_removed_reason=r.match_reason;r.last_card_id=card;r.assigned_card_id=null;r.review_status="excluded";r.match_reason="用户手动从 "+c.title+" 移除";r.review_notes=(r.review_notes||"")+"；用户移除 "+new Date().toISOString();
    }else{
      if(r.review_status==="approved"&&r.assigned_card_id===card)return {...v,already:true};
      if(r.review_status!=="excluded"||r.last_card_id!==card||!r.enwan_removed_reason)throw new Fault("该照片无法直接撤销，请通过回收站恢复",409);
      const fileMap=await reviewedTree(v.baseTree),file=fileMap.get(path);
      if(!file||file.type!=="blob"||file.sha!==r.git_blob)throw new Fault("原图校验失败，未恢复",409);
      r.assigned_card_id=card;r.review_status="approved";r.match_reason=r.enwan_removed_reason;delete r.enwan_removed_reason;r.review_notes=(r.review_notes||"")+"；撤销移除 "+new Date().toISOString();
    }
    const published=buildRelease(data,groups,index);
    // All original bytes and other shards are untouched. The modified shard retains hydrated path and hash fields for restoration.
    const files={"data.js":"window.ENWAN_DATA = "+JSON.stringify(data,null,2)+";\n","reviewed-release.json":JSON.stringify(published,null,2)+"\n","reviews/index.json":JSON.stringify(index,null,2)+"\n",[shard]:"[\n"+rs.map(r=>JSON.stringify(r)).join(",\n")+"\n]"};
    if(await head()!==h){if(attempt===0)continue;throw new Fault("仓库刚有更新，请再次点击",409)}
    const tree=await git("/git/trees","POST",{base_tree:v.baseTree,tree:Object.entries(files).map(([path,content])=>({path:ROOT+path,mode:"100644",type:"blob",content}))});
    const commit=await git("/git/commits","POST",{message:"ENWAN "+(p.action==="delete_photo"?"remove":"restore")+" reference "+source,tree:tree.sha,parents:[h]});
    if(await head()!==h){if(attempt===0)continue;throw new Fault("仓库刚有更新，请再次点击",409)}
    try{await git("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false})}catch(err){if(attempt===0&&err instanceof Fault&&err.status===409)continue;throw err}
    return {head:commit.sha,baseTree:tree.sha,data,index,groups,published};
  }
  throw new Fault("仓库正在更新，请重试",409);
}


let uploadCache=null;
async function uploadSnapshot(h){
  if(uploadCache?.head===h)return structuredClone(uploadCache);
  const v=await load(h);uploadCache=structuredClone(v);return v;
}
async function addPhotos(p){
  if(typeof p.card!=="string"||!/^A\d+$/.test(p.card)||!Array.isArray(p.files)||!p.files.length||p.files.length>12)throw new Fault("上传参数无效");
  let total=0;
  const prepared=[];
  for(const f of p.files){
    if(typeof f.content!=="string"||f.content.length>21*1024*1024)throw new Fault("原图编码无效或过大");
    let b;try{b=decode(f.content)}catch{throw new Fault("原图编码无效")}
    total+=b.length;const ext=imageKind(b);
    if(!b.length||total>15*1024*1024||!ext)throw new Fault("每批仅支持15MB以内的 JPG、PNG、WebP、GIF");
    if(!Number.isSafeInteger(f.width)||!Number.isSafeInteger(f.height)||f.width<1||f.height<1||f.width>50000||f.height>50000)throw new Fault("图片尺寸无效");
    const digest=await hash("SHA-256",b),prefix=new TextEncoder().encode("blob "+b.length+"\0"),bytes=new Uint8Array(prefix.length+b.length);bytes.set(prefix);bytes.set(b,prefix.length);
    const expected=await hash("SHA-1",bytes),id="U"+digest.slice(0,24),path="assets/references/reviewed/"+id+"."+ext;
    prepared.push({name:String(f.name||"照片").slice(0,240),content:f.content,sha256:digest,git_blob:expected,source_key:id,path,file_size:b.length,mime_type:"image/"+ext,width:f.width,height:f.height});
  }
  const uploaded=new Set();
  for(let attempt=0;attempt<2;attempt++){
    const h=await head(),v=await uploadSnapshot(h),{data,index,groups}=v;
    const card=data.cards.find(c=>c.id===p.card);if(!card)throw new Fault("动作卡已不存在",409);
    const byHash=new Map(Object.values(groups).flat().map(r=>[r.sha256,r])),byId=new Set(Object.values(groups).flat().map(r=>r.source_key)),added=[],results=[];
    for(const f of prepared){
      const old=byHash.get(f.sha256);
      if(old){results.push({source_key:old.source_key,name:f.name,status:old.review_status==="approved"&&old.assigned_card_id===p.card?"already":"duplicate",card:old.assigned_card_id});continue}
      if(byId.has(f.source_key))throw new Fault("照片编号冲突",409);
      const r={source_key:f.source_key,source_refs:[],source_document:"后台新增",source_group:"人工选择",source_order:0,sha256:f.sha256,mime_type:f.mime_type,file_size:f.file_size,width:f.width,height:f.height,path:f.path,git_blob:f.git_blob,storage_path:f.path,visual_description:"用户手动选择："+f.name,match_reason:"用户手动添加至 "+card.title,match_type:"reference",assigned_card_id:p.card,review_status:"approved",review_notes:"后台人工审核 "+new Date().toISOString(),sort_order:0};
      byHash.set(f.sha256,r);byId.add(f.source_key);(groups["reviews/uploads.json"]??=[]).push(r);added.push(f);results.push({source_key:f.source_key,name:f.name,status:"added",path:f.path});
    }
    if(!added.length)return {...v,results};
    for(let i=0;i<added.length;i+=3)await Promise.all(added.slice(i,i+3).map(async f=>{if(uploaded.has(f.git_blob))return;const b=await git("/git/blobs","POST",{content:f.content,encoding:"base64"});if(b.sha!==f.git_blob)throw new Fault("GitHub 原图哈希校验失败",502);uploaded.add(f.git_blob)}));
    const published=buildRelease(data,groups,index);
    const contents={"data.js":"window.ENWAN_DATA = "+JSON.stringify(data,null,2)+";\n","reviewed-release.json":JSON.stringify(published,null,2)+"\n","reviews/index.json":JSON.stringify(index,null,2)+"\n","reviews/uploads.json":"[\n"+groups["reviews/uploads.json"].map(r=>JSON.stringify(r)).join(",\n")+"\n]"};
    const entries=Object.entries(contents).map(([path,content])=>({path:ROOT+path,mode:"100644",type:"blob",content})).concat(added.map(f=>({path:ROOT+f.path,mode:"100644",type:"blob",sha:f.git_blob})));
    if(await head()!==h){if(attempt===0)continue;throw new Fault("仓库刚有更新，请重试",409)}
    const tree=await git("/git/trees","POST",{base_tree:v.baseTree,tree:entries});
    const commit=await git("/git/commits","POST",{message:"ENWAN add "+added.length+" reference photo(s)",tree:tree.sha,parents:[h]});
    try{await git("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false})}catch(err){if(attempt===0&&err instanceof Fault&&err.status===409)continue;throw err}
    const snapshot={head:commit.sha,baseTree:tree.sha,data,index,groups,published};uploadCache=structuredClone(snapshot);return {...snapshot,results};
  }
  throw new Fault("仓库正在更新，请重试",409);
}


async function batchPhotos(p){
  if(!["delete","move","restore"].includes(p.operation)||!Array.isArray(p.items)||!p.items.length||p.items.length>1600)throw new Fault("批量操作参数无效");
  const op=p.operation,target=p.target||null;
  if(op==="move"&&!target||target!==null&&(typeof target!=="string"||!/^A\d+$/.test(target)))throw new Fault("请选择目标动作卡");
  const seen=new Set();
  for(const x of p.items){if(!x||typeof x.source!=="string"||!/^(?:[WR]\d{1,4}|U[a-f0-9]{24})$/.test(x.source)||typeof x.path!=="string"||!new RegExp("^assets/references/reviewed/"+x.source+"\\.(jpeg|png|webp|gif)$").test(x.path)||seen.has(x.source))throw new Fault("照片标识无效或重复");seen.add(x.source)}
  for(let attempt=0;attempt<2;attempt++){
    const h=await head(),v=await uploadSnapshot(h),{data,index,groups}=v,cards=new Map(data.cards.map(c=>[c.id,c])),lookup=new Map(Object.entries(groups).flatMap(([shard,rs])=>rs.map(r=>[r.source_key,{r,shard}]))),changed=new Set(),results=[];
    if(target&&!cards.has(target))throw new Fault("目标动作卡已不存在",409);
    const plans=[];
    for(const x of p.items){
      const hit=lookup.get(x.source);if(!hit||hit.r.path!==x.path||!sha(hit.r.git_blob))throw new Fault("照片记录已变化："+x.source,409);
      const {r,shard}=hit;
      const dest=op==="delete"?null:op==="move"?target:target||x.card;
      if(op!=="delete"&&!cards.has(dest))throw new Fault("原动作卡不存在，请指定恢复位置："+x.source,409);
      if(op==="delete"&&r.review_status==="excluded"&&r.last_card_id===x.card){results.push({source:x.source,status:"already"});continue}
      if(op!=="delete"&&r.review_status==="approved"&&r.assigned_card_id===dest){results.push({source:x.source,status:"already"});continue}
      if(op==="restore"){if(r.review_status!=="excluded"||r.last_card_id!==(x.card||null)&&!(r.last_card_id==null&&x.card==null))throw new Fault("回收站记录已变化："+x.source,409)}
      else if(r.review_status!=="approved"||r.assigned_card_id!==x.card||!cards.has(x.card))throw new Fault("照片已移动或删除："+x.source,409);
      plans.push({r,shard,dest});
    }
    if(op==="restore"&&plans.length){const files=await reviewedTree(v.baseTree);for(const {r} of plans){const file=files.get(r.path);if(!file||file.type!=="blob"||file.sha!==r.git_blob||(r.file_size!=null&&file.size!=null&&file.size!==r.file_size))throw new Fault("原图校验失败："+r.source_key,409)}}
    const now=new Date().toISOString();
    for(const {r,shard,dest} of plans){
      const previous=r.match_reason,old=r.assigned_card_id;
      if(op==="delete"){r.enwan_removed_reason=previous;r.last_card_id=old;r.assigned_card_id=null;r.review_status="excluded";r.match_reason="用户批量移除："+cards.get(old).title}
      else if(op==="move"){r.assigned_card_id=dest;r.match_reason="用户批量调整至 "+cards.get(dest).title}
      else{r.assigned_card_id=dest;r.review_status="approved";r.match_reason=dest===r.last_card_id&&r.enwan_removed_reason?r.enwan_removed_reason:"用户批量恢复至 "+cards.get(dest).title;delete r.enwan_removed_reason}
      r.review_notes=(r.review_notes||"")+"；批量"+({delete:"移除",move:"移动",restore:"恢复"}[op])+" "+now+"；原归属 "+(old||r.last_card_id||"无")+"；原依据："+previous;
      changed.add(shard);results.push({source:r.source_key,status:"changed"});
    }
    if(!changed.size)return {...v,results};
    const published=buildRelease(data,groups,index),contents={"data.js":"window.ENWAN_DATA = "+JSON.stringify(data,null,2)+";\n","reviewed-release.json":JSON.stringify(published,null,2)+"\n","reviews/index.json":JSON.stringify(index,null,2)+"\n"};
    for(const shard of changed)contents[shard]="[\n"+groups[shard].map(r=>JSON.stringify(r)).join(",\n")+"\n]";
    if(await head()!==h){if(attempt===0)continue;throw new Fault("仓库正在更新，请重试",409)}
    const tree=await git("/git/trees","POST",{base_tree:v.baseTree,tree:Object.entries(contents).map(([path,content])=>({path:ROOT+path,mode:"100644",type:"blob",content}))});
    const commit=await git("/git/commits","POST",{message:"ENWAN batch "+op+" "+plans.length+" reference photo(s)",tree:tree.sha,parents:[h]});
    try{await git("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false})}catch(err){if(attempt===0&&err instanceof Fault&&err.status===409)continue;throw err}
    const snapshot={head:commit.sha,baseTree:tree.sha,data,index,groups,published};uploadCache=structuredClone(snapshot);return {...snapshot,results};
  }
  throw new Fault("仓库正在更新，请重试",409);
}


function collectPurgePaths(files,plans,rows,cards,published){
  const selected=new Set(plans.map(x=>x.r.source_key));
  const protectedPaths=new Set();
  const protectedHashes=new Set();
  for(const r of rows){if(!r.purged_at&&!selected.has(r.source_key)){for(const p of [r.path,r.storage_path,r.thumbnail_path])if(p)protectedPaths.add(p);if(r.git_blob)protectedHashes.add(r.git_blob);}}
  for(const c of cards)for(const p of c.images||[])protectedPaths.add(p);
  for(const r of published)if(r.path)protectedPaths.add(r.path);
  const paths=new Set();
  const hashes=new Set(plans.map(x=>x.r.git_blob)),digests=new Set(plans.map(x=>x.r.sha256));
  for(const h of hashes)if(protectedHashes.has(h))throw Error("同一原图仍由其他有效照片使用，未删除");
  for(const [path,file] of files){
    if(hashes.has(file.sha)||(/^assets\/references\/word(?:-thumbs)?\/[a-f0-9]{64}\.[a-z0-9]+$/i.test(path)&&digests.has(path.split("/").pop().split(".")[0])))paths.add(path);
  }
  for(const {r,path} of plans){paths.add(path);for(const p of [r.storage_path,r.thumbnail_path])if(p&&files.has(p))paths.add(p);}
  for(const path of [...paths]){
    let paired=null;
    if(/^assets\/references\/legacy\/(?:bride|groom)\/f\/\d+\.[a-z0-9]+$/i.test(path))paired=path.replace("/f/","/t/");
    if(/^assets\/references\/legacy\/(?:bride|groom)\/t\/\d+\.[a-z0-9]+$/i.test(path))paired=path.replace("/t/","/f/");
    if(/^assets\/references\/word\/[a-f0-9]{64}\.[a-z0-9]+$/i.test(path))paired=path.replace("/word/","/word-thumbs/").replace(/\.[^./]+$/,".jpg");
    if(paired&&files.has(paired))paths.add(paired);
  }
  for(const p of paths)if(protectedPaths.has(p)||!files.has(p)||!p.startsWith("assets/references/"))throw Error("图片副本仍被其他有效记录引用或路径异常，未删除："+p);
  return paths;
}
async function referenceTree(tree){let cur=tree;for(const name of ["assets","references"]){const r=await git("/git/trees/"+cur);const x=r.tree.find(t=>t.path===name&&t.type==="tree");if(!x)throw new Fault("素材目录不存在",409);cur=x.sha}const r=await git("/git/trees/"+cur+"?recursive=1");if(r.truncated)throw new Fault("素材目录读取不完整，未删除",409);return new Map(r.tree.filter(t=>t.type==="blob").map(t=>["assets/references/"+t.path,t]))}

async function purgePhotos(p){
  if(!Array.isArray(p.items)||!p.items.length||p.items.length>1600)throw new Fault("请选择需要彻底删除的照片");
  const seen=new Set();
  for(const x of p.items){if(!x||typeof x.source!=="string"||!/^(?:[WR]\d{1,4}|U[a-f0-9]{24})$/.test(x.source)||typeof x.path!=="string"||!new RegExp("^assets/references/reviewed/"+x.source+"\\.(jpeg|png|webp|gif)$").test(x.path)||seen.has(x.source))throw new Fault("照片标识无效或重复");seen.add(x.source)}
  for(let attempt=0;attempt<2;attempt++){
    const h=await head(),v=await uploadSnapshot(h),{data,index,groups}=v,lookup=new Map(Object.entries(groups).flatMap(([shard,rs])=>rs.map(r=>[r.source_key,{r,shard}]))),plans=[],results=[];
    for(const x of p.items){
      const hit=lookup.get(x.source);if(!hit)throw new Fault("照片记录不存在："+x.source,409);
      const {r,shard}=hit;
      if(r.purged_at&&r.review_status==="excluded"&&!r.path&&!r.git_blob){results.push({source:x.source,status:"already"});continue}
      if(r.review_status!=="excluded"||r.assigned_card_id!==null||r.path!==x.path||!sha(r.git_blob)||(r.last_card_id||null)!==(x.card||null))throw new Fault("只能彻底删除仍在回收站的照片："+x.source,409);
      if(v.published.some(m=>m.path===r.path||m.source_key===r.source_key)||data.cards.some(c=>c.images.includes(r.path)))throw new Fault("照片仍在正式图库："+x.source,409);
      plans.push({r,shard,path:r.path});
    }
    if(!plans.length)return {...v,results,removed_paths:[]};
    const files=await referenceTree(v.baseTree);
    for(const {r,path} of plans){const file=files.get(path);if(!file||file.type!=="blob"||file.sha!==r.git_blob||(r.file_size!=null&&file.size!=null&&file.size!==r.file_size))throw new Fault("原图校验失败："+r.source_key,409)}
    let removal;try{removal=collectPurgePaths(files,plans,Object.values(groups).flat(),data.cards,v.published)}catch(e){throw new Fault(e.message,409)}
    const changed=new Set(),now=new Date().toISOString();
    for(const {r,shard} of plans){
      r.purged_at=now;r.path=null;r.git_blob=null;r.storage_path=null;r.thumbnail_path=null;
      delete r.enwan_removed_reason;delete r.last_card_id;delete r.media;delete r.ext;
      r.visual_description="已彻底删除";r.match_reason="用户彻底删除原图，禁止从回收站恢复";
      r.review_notes="原图及可确认的素材副本已从正式分支删除；仅保留防止重复导入的必要审查记录。"+now;
      changed.add(shard);results.push({source:r.source_key,status:"purged"});
    }
    const published=buildRelease(data,groups,index);
    const entries=[...changed].map(shard=>({path:ROOT+shard,mode:"100644",type:"blob",content:"[\n"+groups[shard].map(r=>JSON.stringify(r)).join(",\n")+"\n]"})).concat([...removal].map(path=>({path:ROOT+path,mode:files.get(path).mode||"100644",type:"blob",sha:null})));
    if(await head()!==h){if(attempt===0)continue;throw new Fault("仓库正在更新，请重试",409)}
    const tree=await git("/git/trees","POST",{base_tree:v.baseTree,tree:entries});
    const after=await referenceTree(tree.sha);
    if([...removal].some(path=>after.has(path)))throw new Fault("原图删除未通过验证，未提交",502);
    const commit=await git("/git/commits","POST",{message:"ENWAN permanently remove "+plans.length+" trashed photos and "+removal.size+" verified asset files",tree:tree.sha,parents:[h]});
    try{await git("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false})}catch(err){if(attempt===0&&err instanceof Fault&&err.status===409)continue;throw err}
    const snapshot={head:commit.sha,baseTree:tree.sha,data,index,groups,published};uploadCache=structuredClone(snapshot);return {...snapshot,results,removed_paths:[...removal]};
  }
  throw new Fault("仓库正在更新，请重试",409);
}


async function importTrash(p){
  if(!Array.isArray(p.files)||!p.files.length||p.files.length>48)throw new Fault("原稿补录批次无效");
  const prepared=[],seen=new Set();let total=0;
  for(const f of p.files){
    if(!f||typeof f.source!=="string"||!/^[WR]\d{1,4}$/.test(f.source)||seen.has(f.source)||typeof f.content!=="string"||f.content.length>21*1024*1024)throw new Fault("原稿补录参数无效");
    seen.add(f.source);let b;try{b=decode(f.content)}catch{throw new Fault("原图编码无效")}
    total+=b.length;const ext=imageKind(b);if(!b.length||total>15*1024*1024||!ext)throw new Fault("每批原图合计不得超过15MB");
    const digest=await hash("SHA-256",b),prefix=new TextEncoder().encode("blob "+b.length+"\0"),bytes=new Uint8Array(prefix.length+b.length);bytes.set(prefix);bytes.set(b,prefix.length);
    prepared.push({source:f.source,content:f.content,sha256:digest,git_blob:await hash("SHA-1",bytes),file_size:b.length,ext,path:"assets/references/reviewed/"+f.source+"."+ext});
  }
  const uploaded=new Set();
  for(let attempt=0;attempt<2;attempt++){
    const h=await head(),v=await uploadSnapshot(h),{data,index,groups}=v,lookup=new Map(Object.entries(groups).flatMap(([shard,rs])=>rs.map(r=>[r.source_key,{r,shard}]))),plans=[],results=[];
    for(const f of prepared){
      const hit=lookup.get(f.source);if(!hit)throw new Fault("无原稿审查记录："+f.source,409);const {r,shard}=hit;
      if(r.purged_at||r.review_status!=="excluded"){results.push({source:f.source,status:"skipped"});continue}
      if(r.sha256!==f.sha256||r.file_size!==f.file_size)throw new Fault("原稿内容与审查记录不一致："+f.source,409);
      if(r.path&&r.git_blob){results.push({source:f.source,status:"already"});continue}
      if(r.path&&r.path!==f.path||r.git_blob&&r.git_blob!==f.git_blob)throw new Fault("原图身份冲突："+f.source,409);
      plans.push({r,shard,f});
    }
    if(!plans.length)return {...v,results};
    const treeMap=await reviewedTree(v.baseTree);
    for(const {f} of plans){const file=treeMap.get(f.path);if(file&&(file.sha!==f.git_blob||file.type!=="blob"))throw new Fault("目录中已有不同原图："+f.source,409)}
    for(let i=0;i<plans.length;i+=6)await Promise.all(plans.slice(i,i+6).map(async ({f})=>{if(uploaded.has(f.git_blob)||treeMap.has(f.path))return;const b=await git("/git/blobs","POST",{content:f.content,encoding:"base64"});if(b.sha!==f.git_blob)throw new Fault("原图Git哈希不一致："+f.source,502);uploaded.add(f.git_blob)}));
    const changed=new Set();
    for(const {r,shard,f} of plans){r.path=f.path;r.git_blob=f.git_blob;r.storage_path=f.path;r.thumbnail_path=f.path;r.review_notes=(r.review_notes||"")+"；用户补录原稿排除图至回收站，仍保持排除。";changed.add(shard);results.push({source:f.source,status:"imported"})}
    const published=buildRelease(data,groups,index);
    const entries=[...changed].map(shard=>({path:ROOT+shard,mode:"100644",type:"blob",content:"[\n"+groups[shard].map(r=>JSON.stringify(r)).join(",\n")+"\n]"})).concat(plans.map(({f})=>({path:ROOT+f.path,mode:"100644",type:"blob",sha:f.git_blob})));
    if(await head()!==h){if(attempt===0)continue;throw new Fault("仓库正在更新，请重新补录",409)}
    const tree=await git("/git/trees","POST",{base_tree:v.baseTree,tree:entries});
    const commit=await git("/git/commits","POST",{message:"ENWAN import "+plans.length+" excluded original photos into recycle bin",tree:tree.sha,parents:[h]});
    try{await git("/git/refs/heads/"+BRANCH,"PATCH",{sha:commit.sha,force:false})}catch(err){if(attempt===0&&err instanceof Fault&&err.status===409)continue;throw err}
    const snapshot={head:commit.sha,baseTree:tree.sha,data,index,groups,published};uploadCache=structuredClone(snapshot);return {...snapshot,results};
  }
  throw new Fault("仓库正在更新，请重新补录",409);
}


return async function(action,payload={}){
 const p={...payload,action};
 if(action==="load")return uploadSnapshot(await head());
 if(action==="add_photos")return addPhotos(p);
 if(action==="batch_photos")return batchPhotos(p);
 if(action==="purge_photos")return purgePhotos(p);
 if(action==="import_trash")return importTrash(p);
 if(action==="upload")return upload(p);
 if(action==="save")return save(p);
 if(action==="save_directory")return saveDirectory(p);
 if(action==="delete_photo"||action==="restore_photo")return photoChange(p);
 throw new Fault("未知操作");
};
};
