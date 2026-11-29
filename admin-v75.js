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
(function admin(){
  "use strict";
  const CATS=["环境与场布","晨间准备","单人肖像","新人双人互动","家庭与亲友","接亲与转场","婚礼仪式","宴会与庆祝","男方拍摄","女方拍摄"], LEVELS=["纪实优先","轻引导","条件选拍"];
  const $=id=>document.getElementById(id), node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}, button=(txt,fn)=>{const b=node("button",txt);b.type="button";b.onclick=fn;return b}, opt=(v,t)=>{const o=node("option",t);o.value=v;return o};
  let token="",head="",baseTree="",data=null,index=null,groups={},published=[],dirty=false,staged=new Map(),busy=false,selectedCard="",page=0,selectedImage="",draftNew=false,requestedCard=/^#card-(A\d+)$/.exec(location.hash)?.[1]||"",pendingDelete=null,lastRemoved=null;
  const rows=()=>Object.values(groups).flat();
  const uploadQueue=[],localPreviews=new Map();let uploading=false,uploadSeq=0;
  let treeEditor=null;let libraryMode="live",liveVisible=[],trashPage=[],trashVisible=[],lastBatch=null;const liveSelected=new Map(),trashSelected=new Map();
  const status=t=>{$("status").textContent=t;const d=$("directory-status");if(d)d.textContent=t};
  function syncUndo(){$("quick-undo").hidden=(!lastRemoved&&!lastBatch)||!token||!data;$("quick-undo").disabled=busy;}
  const b64=bytes=>{let s="";for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s)};
  const decode=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));
  let direct=null;
  const DEVICE_KEY="enwan-admin-github-pat-v1";
  function clearAccess(){direct=null;token="";try{localStorage.removeItem(DEVICE_KEY)}catch{}}
  function storedCredential(){try{return localStorage.getItem(DEVICE_KEY)||""}catch{return ""}}
  function setConnection(credential){direct=window.ENWAN_DIRECT(credential);token="connected";}
  async function server(action,payload={}){if(!direct)throw Error("请先输入 GitHub 仓库授权令牌");try{return await direct(action,payload)}catch(e){if(e.status===401){clearAccess();$("show-auth").hidden=false;$("auth").hidden=false;$("auth").open=true;$("trash-panel").hidden=true;$("writebar").hidden=true;$("editor").hidden=true;data=null;libraryMode="live";$("visual").hidden=false;$("task-admin").hidden=false;$("tab-live").classList.add("active");$("tab-trash").classList.remove("active");$("tab-directory").classList.remove("active");$("tab-directory").setAttribute("aria-pressed","false");$("tree-panel").hidden=true;$("tab-live").setAttribute("aria-pressed","true");$("tab-trash").setAttribute("aria-pressed","false");throw Error("GitHub 令牌已失效，请重新连接")}throw e}}
  function applySnapshot(v){if(!/^[a-f0-9]{40}$/.test(v?.head||"")||!v.data?.cards||!v.index?.counts||!v.groups||!Array.isArray(v.published))throw Error("服务器未返回完整保存结果，请重新读取核对");head=v.head;baseTree=v.baseTree;data=v.data;index=v.index;groups=v.groups;published=v.published;for(const s of staged.values())URL.revokeObjectURL(s.url);staged.clear();dirty=false;selectedCard=data.cards.some(c=>c.id===selectedCard)?selectedCard:data.cards[0]?.id||"";$("editor").hidden=false;$("writebar").hidden=false;$("auth").hidden=true;$("show-auth").hidden=true;$("connect-retry").hidden=true;render();updateTargetOptions();syncUndo()}
  async function load(){status("正在读取正式照片，可先点击要删除的照片…");applySnapshot(await server("load"));status("已连接 · 勾选照片即可批量操作。");focusRequested()}
  async function loginComplete(){await load();if(pendingDelete){const target=pendingDelete;pendingDelete=null;await deletePhoto(target)}}
  function locked(on){busy=on;$("publish").disabled=on||!dirty;$("reload").disabled=on;$("logout").disabled=on;$("login").disabled=on;$("connect-retry").disabled=on;$("editor").inert=on;$("visual").inert=on&&!!data&&!uploading;$("task-admin").inert=on;$("directory-admin").inert=on;$("tree-panel").inert=on;if(!on&&libraryMode==="directory")treeEditor?.updateStatus();syncUndo();syncBulk()}
  async function run(fn){if(busy)return;locked(true);try{await fn()}catch(e){status((dirty?"尚未保存：":"")+(e.message||"操作失败"));if(dirty)$("publish").hidden=false}finally{locked(false)}}
  function cardOptions(select, includeBlank=false){fillDirectoryTargets(select,includeBlank?"请选择动作卡":null)}
  function mark(){dirty=true;published=buildRelease(data,groups,index);render();status("正在自动保存到 GitHub…");if(busy)return publishChanges();return run(publishChanges)}
  function render(){
    const c=index.counts,original=published.filter(r=>/^[WR]\d+$/.test(r.source_key)).length,extra=published.length-original;$("counts").textContent=`${dirty?"待保存":"当前仓库"}：${published.length} 张参考图 · ${data.cards.length} 组拍摄内容`;$("audit-counts").textContent=`当前采用：原稿 ${original} 张，补充及新增 ${extra} 张。历史审查：原稿 ${c.reviewed}/1482 张，未采用 ${c.excluded} 张（含已删除），待审核 ${c.pending} 张；补充及新增记录共 ${c.user_uploads||0} 条（含未采用及已删除记录）。`;
    $("publish").hidden=!dirty;$("publish").disabled=busy||!dirty;$("dirty").textContent=dirty?"有未保存的修改 · 保存失败时可重试":"本地无待保存修改 · 前台发布状态未核验";$("actions").hidden=false;cardOptions($("upload-card"),true);cardOptions($("card-select"));
    $("card-select").value=selectedCard;renderCard();renderImages();renderVisual();renderTasks();renderDirectoryEditor();if(libraryMode==="directory")treeEditor?.refresh();syncBulk()
  }
  function imageUrl(r){if(localPreviews.has(r.source_key))return localPreviews.get(r.source_key);if(staged.has(r.source_key))return staged.get(r.source_key).url;if(r.path&&new RegExp("^assets/references/reviewed/"+r.source_key+"\\.(jpeg|png|webp|gif)$").test(r.path))return new URL(r.path,location.href).href;return null}

  function selectionRecord(r,trash=false){return {source:r.source_key,card:(trash?r.last_card_id:r.assigned_card_id)||null,path:r.path}}
  function selectedMap(){return libraryMode==="trash"?trashSelected:liveSelected}
  function attachCheck(tile,record,map){
    const label=node("label",undefined,"photo-select"),input=node("input");input.type="checkbox";input.checked=map.has(record.source);input.setAttribute("aria-label","选择照片 "+record.source);label.append(input);tile.append(label);tile.classList.toggle("selected-photo",input.checked);
    input.onchange=()=>{if(!token||!data){input.checked=false;canEdit(record.card);return}if(busy||dirty){input.checked=map.has(record.source);return}if(input.checked)map.set(record.source,record);else map.delete(record.source);tile.classList.toggle("selected-photo",input.checked);syncBulk()};
    return input;
  }
  function updateTargetOptions(){fillDirectoryTargets($("bulk-target"),libraryMode==="trash"?"选择恢复目标动作卡":"选择目标动作卡")}
  function syncBulk(){
    const map=selectedMap(),n=map.size,trash=libraryMode==="trash",unavailable=busy||dirty||!data||!token;$("trash-import").disabled=unavailable;
    $("bulk-bar").hidden=!n||libraryMode==="directory";$("bulk-count").textContent="已选 "+n+" 张";$("bulk-move").hidden=trash;$("bulk-delete").hidden=trash;$("bulk-restore").hidden=!trash;$("bulk-purge").hidden=!trash;
    $("bulk-move").disabled=unavailable;$("bulk-delete").disabled=unavailable;$("bulk-restore").disabled=unavailable;$("bulk-purge").disabled=unavailable;$("bulk-target").disabled=unavailable;$("bulk-clear").disabled=busy;
    $("select-live").disabled=unavailable||!liveVisible.length;$("select-trash-page").disabled=unavailable||!trashPage.length;$("select-trash-all").disabled=unavailable||!trashVisible.length;
  }
  function selectRecords(records,map){if(busy||dirty||!data)return;const all=records.every(r=>map.has(r.source));for(const r of records)if(all)map.delete(r.source);else map.set(r.source,r);if(map===liveSelected)renderVisual();else renderImages();syncBulk()}
  function switchLibrary(mode){if(mode==="trash"&&!data){canEdit();return false}if(libraryMode==="directory"&&mode!=="directory"&&treeEditor?.changed()){status("请先保存目录，或撤销本次调整后再离开目录管理。");return false}libraryMode=mode;for(const [id,v] of [["tab-live","live"],["tab-directory","directory"],["tab-trash","trash"]]){$(id).classList.toggle("active",mode===v);$(id).setAttribute("aria-pressed",String(mode===v))}$("visual").hidden=mode!=="live";$("tree-panel").hidden=mode!=="directory";$("task-admin").hidden=mode!=="live";$("directory-admin").hidden=mode==="trash";$("trash-panel").hidden=mode!=="trash";$("bulk-target").value="";updateTargetOptions();if(mode==="trash")renderImages();else if(mode==="directory")treeEditor?.open();else renderVisual();syncBulk();window.scrollTo(0,0);return true}
  async function executeBatch(operation,items,target=null,undo=false){
    if(!items.length)return;
    status("正在"+({delete:"删除",move:"移动",restore:"恢复"}[operation])+" "+items.length+" 张照片 · 一次保存…");
    const v=await server("batch_photos",{operation,items,target});
    if(!Array.isArray(v.results)||v.results.length!==items.length||!Array.isArray(v.published))throw Error("服务器未返回完整结果，请重新读取核对");
    const map=new Map(v.published.map(r=>[r.source_key,r]));
    for(const item of items){const r=map.get(item.source);if(operation==="delete"?!!r:(!r||r.assigned_card_id!==(target||item.card)))throw Error("操作结果未确认，请重新读取核对")}
    if(operation==="delete"){lastBatch=items.map(x=>({...x}));lastRemoved=null}
    else if(undo)lastBatch=null;
    for(const x of items){liveSelected.delete(x.source);trashSelected.delete(x.source)}
    applySnapshot(v);updateTargetOptions();$("actions").hidden=false;syncBulk();syncUndo();status("已"+({delete:"删除",move:"移动",restore:"恢复"}[operation])+" "+items.length+" 张 · 已保存 "+head.slice(0,8)+(operation==="delete"?" · 可撤销或在回收站恢复":""));
  }
  function requestBatch(operation){if(busy||dirty||!data)return;const items=[...selectedMap().values()],target=operation==="delete"?null:$("bulk-target").value||null;if(!items.length)return;if(operation==="move"&&!target)return;if(operation==="restore"&&!target){status("请选择要恢复到的目标动作卡");$("bulk-target").focus();return}if(operation==="delete"&&!confirm("删除选中的 "+items.length+" 张照片？原图保留在回收站。"))return;run(()=>executeBatch(operation,items,target))}

  async function purgeSelected(items){
    status("正在彻底删除 "+items.length+" 张原图 · 一次保存…");
    const v=await server("purge_photos",{items});
    if(!Array.isArray(v.results)||v.results.length!==items.length||!v.groups||!Array.isArray(v.published))throw Error("删除结果未确认，请重新读取核对");
    const ledger=new Map(Object.values(v.groups).flat().map(r=>[r.source_key,r])),pub=new Set(v.published.map(r=>r.source_key)),ids=new Set(items.map(x=>x.source));
    for(const item of items){const r=ledger.get(item.source);if(!r?.purged_at||r.path||r.git_blob||pub.has(item.source))throw Error("原图删除结果未确认："+item.source)}
    for(const x of items){liveSelected.delete(x.source);trashSelected.delete(x.source);const url=localPreviews.get(x.source);if(url)URL.revokeObjectURL(url);localPreviews.delete(x.source)}
    if(lastBatch){lastBatch=lastBatch.filter(x=>!ids.has(x.source));if(!lastBatch.length)lastBatch=null}if(lastRemoved&&ids.has(lastRemoved.source))lastRemoved=null;
    applySnapshot(v);updateTargetOptions();$("actions").hidden=false;syncBulk();syncUndo();status("已彻底删除 "+items.length+" 张照片"+(Array.isArray(v.removed_paths)?" · 清理 "+v.removed_paths.length+" 个原图及副本文件":"")+" · 已保存 "+head.slice(0,8)+" · 无法恢复");
    try{if("caches" in window){const paths=new Set([...items.map(x=>x.path),...(Array.isArray(v.removed_paths)?v.removed_paths.filter(p=>typeof p==="string"&&p.startsWith("assets/references/")):[])].map(p=>new URL(p,location.href).pathname));for(const name of await caches.keys()){if(!name.startsWith("enwan-shotlist-"))continue;const c=await caches.open(name);for(const req of await c.keys())if(paths.has(new URL(req.url).pathname))await c.delete(req)}}}catch{}
  }
  function requestPurge(){if(libraryMode!=="trash"||busy||dirty||!data||!token)return;const items=[...trashSelected.values()];if(!items.length)return;if(!confirm("彻底删除选中的 "+items.length+" 张照片？\n将删除正式分支内的原图及可确认的重复素材、对应缩略图，不另建备份；无法在后台撤销或恢复。\n不涉及其他分支、Git 历史和外部原始文档。"))return;run(()=>purgeSelected(items))}


  async function readZipMedia(file,visit){
    const tail=new Uint8Array(await file.slice(Math.max(0,file.size-65557)).arrayBuffer()),d=new DataView(tail.buffer);
    let end=-1;for(let p=tail.length-22;p>=0;p--)if(d.getUint32(p,true)===0x06054b50&&p+22+d.getUint16(p+20,true)===tail.length){end=p;break}
    if(end<0)throw Error("不能识别 Word 文件："+file.name);
    const count=d.getUint16(end+10,true),size=d.getUint32(end+12,true),offset=d.getUint32(end+16,true);
    if(d.getUint16(end+4,true)||d.getUint16(end+6,true)||count===65535||offset+size>file.size||size>32*1024*1024)throw Error("不支持此压缩包结构："+file.name);
    const central=new Uint8Array(await file.slice(offset,offset+size).arrayBuffer()),v=new DataView(central.buffer),decoder=new TextDecoder();let pos=0;
    for(let n=0;n<count;n++){
      if(pos+46>central.length||v.getUint32(pos,true)!==0x02014b50)throw Error("Word 图片目录损坏");
      const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),compressed=v.getUint32(pos+20,true),plain=v.getUint32(pos+24,true),nameLen=v.getUint16(pos+28,true),extraLen=v.getUint16(pos+30,true),commentLen=v.getUint16(pos+32,true),local=v.getUint32(pos+42,true),name=decoder.decode(central.slice(pos+46,pos+46+nameLen));
      pos+=46+nameLen+extraLen+commentLen;
      if(!/^word\/media\/[^/]+\.(?:jpe?g|png|webp|gif)$/i.test(name)||!plain||plain>15*1024*1024)continue;
      if(flags&1||![0,8].includes(method)||local+30>file.size)throw Error("不支持的图片编码："+name);
      const header=new DataView(await file.slice(local,local+30).arrayBuffer());if(header.getUint32(0,true)!==0x04034b50)throw Error("图片数据损坏："+name);
      const begin=local+30+header.getUint16(26,true)+header.getUint16(28,true);if(begin+compressed>file.size)throw Error("图片数据越界");
      const raw=file.slice(begin,begin+compressed);
      const bytes=method===0?new Uint8Array(await raw.arrayBuffer()):new Uint8Array(await new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      if(bytes.length!==plain)throw Error("原图解压长度不符："+name);
      await visit(bytes,name);
    }
  }
  async function importOriginalDocs(files){
    if(!files.length)return;
    const eligible=new Map(rows().filter(r=>!r.purged_at&&r.review_status==="excluded"&&/^[WR]\d+$/.test(r.source_key)&&!(r.path&&r.git_blob)).map(r=>[r.sha256,r.source_key]));
    if(!eligible.size){status("原稿排除图已全部补录");return}
    let batch=[],size=0,saved=0,scanned=0,matched=0,initial=eligible.size;
    async function flush(){
      if(!batch.length)return;
      status("正在补录原稿 · 已保存 "+saved+" / "+initial+" 张；请保持页面打开");
      const result=await server("import_trash",{files:batch});
      if(!Array.isArray(result.results)||result.results.length!==batch.length)throw Error("补录结果未确认");
      const ledger=new Map(Object.values(result.groups||{}).flat().map(r=>[r.source_key,r]));
      for(const item of result.results){const r=ledger.get(item.source);if(item.status==="imported"||item.status==="already"){if(!r||r.purged_at||r.review_status!=="excluded"||!r.path||!r.git_blob)throw Error("补录结果校验失败："+item.source);if(item.status==="imported")saved++}else if(item.status!=="skipped")throw Error("未知补录结果")}
      applySnapshot(result);batch=[];size=0;
    }
    for(const file of files){
      status("正在读取 "+file.name+" · 已保存 "+saved+" 张");
      await readZipMedia(file,async(bytes)=>{
        scanned++;const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join(""),source=eligible.get(sha);
        if(!source)return;eligible.delete(sha);matched++;
        if(batch.length>=32||size+bytes.length>12*1024*1024)await flush();
        batch.push({source,content:b64(bytes)});size+=bytes.length;
      });
      await flush();
    }
    status("原稿补录完成 · 扫描 "+scanned+" 张 · 匹配 "+matched+" 张 · 实际新增 "+saved+" 张 · 尚缺 "+rows().filter(r=>!r.purged_at&&r.review_status==="excluded"&&/^[WR]\d+$/.test(r.source_key)&&!(r.path&&r.git_blob)).length+" 张");
  }

  function renderImages(){
    const q=$("search").value.trim().toLowerCase();const list=rows().filter(r=>!r.purged_at&&r.review_status==="excluded"&&!r.assigned_card_id&&(!q||r.source_key.toLowerCase().includes(q))).sort((a,b)=>a.source_key.localeCompare(b.source_key,undefined,{numeric:true}));
    const missing=rows().filter(r=>!r.purged_at&&r.review_status==="excluded"&&/^[WR]\d+$/.test(r.source_key)&&!(r.path&&r.git_blob)).length;$("trash-import-panel").hidden=!missing;$("trash-import-count").textContent="原图待补录 "+missing+" 张";$("trash-import").disabled=busy||dirty;const limit=40;page=Math.max(0,Math.min(page,Math.ceil(list.length/limit)-1));$("trash-total").textContent=`${rows().filter(r=>!r.purged_at&&r.review_status==="excluded"&&!r.assigned_card_id).length.toLocaleString("zh-CN")} 张`;$("page").textContent=$("page-bottom").textContent=`${q?list.length+" 张 · ":""}${page+1} / ${Math.max(1,Math.ceil(list.length/limit))} 页`;$("prev").disabled=$("prev-bottom").disabled=page===0;$("next").disabled=$("next-bottom").disabled=(page+1)*limit>=list.length;
    trashVisible=list.filter(r=>r.review_status==="excluded"&&r.path&&r.git_blob).map(r=>selectionRecord(r,true));trashPage=list.slice(page*limit,(page+1)*limit).filter(r=>r.review_status==="excluded"&&r.path&&r.git_blob).map(r=>selectionRecord(r,true));const g=$("images");g.replaceChildren();if(!list.length)g.append(node("p",q?"没有匹配的照片":"回收站为空"));
    for(const r of list.slice(page*limit,(page+1)*limit)){
      const a=node("article",undefined,"item");const url=imageUrl(r);if(url){const im=node("img");im.src=url;im.loading="lazy";im.alt=r.source_key+" "+r.visual_description;a.append(im)}else a.append(node("div",r.review_status==="excluded"?"原图待补录":"未发布原图","noimage"));
      a.append(node("strong",r.source_key));if(r.path&&r.git_blob){const input=attachCheck(a,selectionRecord(r,true),trashSelected);a.classList.add("trash-selectable");a.onclick=e=>{if(!e.target.closest(".photo-select"))input.click()};}
      g.append(a);
    }
    syncBulk();
  }
  function fillCardDirectories(id='',chosen=''){const s=$("cdirs");s.replaceChildren();for(const r of data.reference_directory||[])for(const st of r.stages){const group=node("optgroup");group.label=r.title+" / "+st.title;for(const g of st.groups){const o=opt(g.id,g.title);o.selected=id?g.cards.includes(id):g.id===chosen;group.append(o)}s.append(group)}renderCardDirectoryPicker()}
  function renderCard(){if(draftNew)return;
    const c=data.cards.find(x=>x.id===selectedCard);$("card-form").hidden=!c;if(!c)return;
    $("card-id").textContent=c.title;
    $("ctitle").value=c.title;$("ccat").value=c.category;$("clevel").value=c.action_level||LEVELS[1];$("cwhen").value=c.applicable_when||"";$("cprompt").value=c.prompt||"";$("ccamera").value=c.camera||"";$("ccheck").value=c.delivery_check||"";
    $("card-images").textContent="已采用 "+c.images.length+" 张图片";fillCardDirectories(c.id);
  }
  $("login").onclick=()=>run(async()=>{const credential=$("admin-password").value.trim(),remember=$("remember-device").checked;$("admin-password").value="";clearAccess();setConnection(credential);try{await loginComplete()}catch(e){if(!direct)clearAccess();throw e}if(remember){try{localStorage.setItem(DEVICE_KEY,credential);if(storedCredential()!==credential)throw Error("local storage");status("已连接 GitHub · 已记住此设备 · 下次自动进入")}catch{status("已连接 GitHub，但浏览器禁止保存令牌，刷新后需重新输入。")}}});

  $("reload").onclick=()=>{if(treeEditor?.changed()&&!treeEditor.discard())return;if(dirty&&!confirm("放弃未提交修改并重新读取 GitHub？"))return;lastRemoved=null;lastBatch=null;liveSelected.clear();trashSelected.clear();run(load)};
  $("logout").onclick=()=>{if(treeEditor?.changed()&&!treeEditor.discard())return;if(dirty&&!confirm("放弃未提交修改并退出？"))return;clearAccess();location.reload()};
  $("search").oninput=()=>{page=0;renderImages()};function turnTrashPage(delta){page+=delta;renderImages();$("trash-panel").scrollIntoView({block:"start",behavior:"auto"})}$("prev").onclick=$("prev-bottom").onclick=()=>turnTrashPage(-1);$("next").onclick=$("next-bottom").onclick=()=>turnTrashPage(1);
  for(const x of CATS)$("ccat").append(opt(x,x));for(const x of LEVELS)$("clevel").append(opt(x,x));
  $("card-select").onchange=()=>{selectedCard=$("card-select").value;renderCard()};
  function openCard(id){
    if(!canEdit(id))return;draftNew=false;selectedCard=id;renderCard();$("delete-card").hidden=false;$("card-dialog").showModal();
  }
  function openNew(){
    if(!canEdit())return;draftNew=true;const chosen=$("visual-cat").value;
    $("card-form").hidden=false;$("card-id").textContent="新建动作卡";$("card-images").textContent="保存后可直接添加照片";$("ctitle").value="";fillCardDirectories("",$("visual-group").value);$("ccat").value=chosen||CATS[0];$("clevel").value=LEVELS[2];for(const id of ["cwhen","cprompt","ccamera","ccheck"])$(id).value="";$("delete-card").hidden=true;$("card-dialog").showModal();$("ctitle").focus();
  }
  $("close-card").onclick=()=>{$("card-dialog").close();draftNew=false};
  $("card-dialog").addEventListener("close",()=>{draftNew=false});
  $("save-card").onclick=()=>{
    const title=$("ctitle").value.trim(),promptText=$("cprompt").value.trim(),camera=$("ccamera").value.trim();
    if(!title||!promptText||!camera){alert("名称、现场口令、摄影机位必填");return}
    let c=data.cards.find(x=>x.id===selectedCard);
    if(draftNew){const used=new Set([...data.cards.map(x=>x.id),...Object.keys(data.card_aliases||{}),...rows().map(r=>r.last_card_id)]);let i=34;while(used.has("A"+String(i).padStart(2,"0")))i++;c={id:"A"+String(i).padStart(2,"0"),is_core:false,images:[],image_notes:[]};data.cards.push(c);selectedCard=c.id}
    if(!c)return;const folderIds=new Set([...$("cdirs").selectedOptions].map(o=>o.value));if(!folderIds.size){status("请选择至少一个所属拍摄项目");if(draftNew){data.cards=data.cards.filter(x=>x.id!==c.id);selectedCard=data.cards[0]?.id||""}return;}for(const r of data.reference_directory||[])for(const s of r.stages)for(const g of s.groups){if(folderIds.has(g.id)){if(!g.cards.includes(c.id))g.cards.push(c.id)}else g.cards=g.cards.filter(id=>id!==c.id)}Object.assign(c,{title,category:$("ccat").value,action_level:$("clevel").value,applicable_when:$("cwhen").value.trim(),prompt:promptText,camera,delivery_check:$("ccheck").value.trim()});draftNew=false;$("card-dialog").close();mark();requestedCard=c.id;focusRequested();
  };
  $("new-card").onclick=openNew;
  $("delete-card").onclick=()=>{const c=data.cards.find(x=>x.id===selectedCard);if(!c)return;if(busy||uploading||dirty){status("请先完成当前保存");return}const photos=rows().filter(r=>r.assigned_card_id===c.id);if(!confirm("删除「"+c.title+"」？"+(photos.length?"其中 "+photos.length+" 张照片将移入回收站，原图保留。":"")))return;for(const r of photos)exclude(r,"用户删除动作卡 "+c.title);for(const t of data.stages.flatMap(s=>s.items))t.reference_ids=[];data.cards=data.cards.filter(x=>x.id!==c.id);for(const r of data.reference_directory||[])for(const s of r.stages)for(const g of s.groups)g.cards=g.cards.filter(id=>id!==c.id);selectedCard=data.cards[0]?.id||"";$("card-dialog").close();mark()};
  async function stageImage(f,card,desc,reason){
    const exts={"image/jpeg":"jpeg","image/png":"png","image/webp":"webp","image/gif":"gif"};
    if(!exts[f.type]||f.size>15*1024*1024||!f.size)throw Error("仅支持不超过15MB的 JPG、PNG、WebP、GIF");
    if(!data.cards.some(c=>c.id===card))throw Error("动作卡不存在");
    const bitmap=await createImageBitmap(f),width=bitmap.width,height=bitmap.height;bitmap.close();
    const bytes=new Uint8Array(await f.arrayBuffer()),hex=buffer=>Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,"0")).join(""),hash=hex(await crypto.subtle.digest("SHA-256",bytes));
    if(rows().some(r=>r.sha256===hash))throw Error("相同原图已存在，请移动或恢复已有图片");
    const prefix=new TextEncoder().encode("blob "+bytes.length+"\0"),gitBytes=new Uint8Array(prefix.length+bytes.length);gitBytes.set(prefix);gitBytes.set(bytes,prefix.length);const expected=hex(await crypto.subtle.digest("SHA-1",gitBytes));
    const id="U"+hash.slice(0,24),path="assets/references/reviewed/"+id+"."+exts[f.type];
    const b=await server("upload",{content:b64(bytes)});if(b.sha!==expected)throw Error("GitHub 原图哈希校验失败");
    const r={source_key:id,source_refs:[],source_document:"后台新增",source_group:"人工选择",source_order:0,sha256:hash,mime_type:f.type,file_size:f.size,width,height,path,git_blob:b.sha,storage_path:new URL(path,location.href).href,visual_description:desc||("用户手动选择："+f.name),match_reason:reason||("用户手动添加至 "+data.cards.find(c=>c.id===card).title),match_type:"reference",assigned_card_id:card,review_status:"approved",review_notes:"后台人工审核 "+new Date().toISOString(),sort_order:0};
    (groups["reviews/uploads.json"]??=[]).push(r);staged.set(id,{path,sha:b.sha,url:URL.createObjectURL(f)});return r;
  }
  function canEdit(card){
    if(uploading){status("照片正在保存，可以继续添加照片或浏览，其他编辑请在保存结束后操作。");return false}if(token&&data)return true;if($("directory-dialog")?.open)$("directory-dialog").close();requestedCard=card||requestedCard;if(busy||direct&&storedCredential()){status("正在读取本机授权，请在连接完成后操作；如读取失败，点击重试连接。");return false}$("auth").hidden=false;$("auth").open=true;$("auth").scrollIntoView({behavior:"smooth",block:"start"});$("admin-password").focus();status("请输入仅授权 enwan 仓库的 GitHub Token。");return false;
  }
  function focusRequested(){if(!requestedCard)return;const v=data||window.ENWAN_DATA,id=v?.card_aliases?.[requestedCard]||requestedCard;requestedCard="";let c=document.getElementById("card-"+id);if(!c){const loc=window.ENWAN_DIRECTORY.locations(window.ENWAN_DIRECTORY.directory(v),id)[0];if(loc){$("visual-search").value="";chooseScene(loc.root.id,loc.stage.id,loc.group.id);c=document.getElementById("card-"+id)}}if(c)c.scrollIntoView({behavior:"smooth",block:"start"})}
  function exclude(r,why){r.last_card_id=r.assigned_card_id;r.assigned_card_id=null;r.review_status="excluded";r.review_notes=(r.review_notes||"")+"；原采用依据："+r.match_reason+"；用户移除 "+new Date().toISOString();r.match_reason=why;}
  function requestDelete(target){if(busy){if(!data){pendingDelete=target;status("正在读取照片，读取成功后将删除 "+target.source)}else status("正在保存，请稍后再操作");return}if(dirty){status("上一项修改尚未保存，请先重试保存或重新读取");return}if(!token||!data){pendingDelete=target;canEdit(target.card);status("登录管理员后继续删除 "+target.source);return}run(()=>deletePhoto(target))}
  async function deletePhoto(target){if(dirty)throw Error("上一项修改尚未保存");const r=rows().find(r=>r.source_key===target.source&&r.path===target.path&&r.assigned_card_id===target.card&&r.review_status==="approved");if(!r){status("这张照片已移除或归属变化，请重新读取确认");return}status("正在删除 "+target.source+" · 保存至正式仓库…");const v=await server("delete_photo",{source:target.source,card:target.card,path:target.path});if(v.published?.some(x=>x.source_key===target.source))throw Error("删除尚未生效，请重新读取核对");applySnapshot(v);lastRemoved={source:target.source,card:target.card,path:target.path};$("actions").hidden=false;status("已删除 "+target.source+" · "+head.slice(0,8)+" · 可撤销；公开网站部署后生效");syncUndo()}
  $("quick-undo").onclick=()=>run(async()=>{if(lastBatch){await executeBatch("restore",lastBatch,null,true);return}if(dirty)throw Error("请先处理尚未保存的修改");const u=lastRemoved;if(!u)return;status("正在恢复 "+u.source+"…");const v=await server("restore_photo",{source:u.source,card:u.card,path:u.path});if(!v.published?.some(x=>x.source_key===u.source&&x.assigned_card_id===u.card))throw Error("恢复尚未生效，请重新读取核对");applySnapshot(v);lastRemoved=null;status("已恢复 "+u.source+" · "+head.slice(0,8));syncUndo()});
  function pickReplacement(card,old){
    if(!canEdit(card))return;const inp=node("input");inp.type="file";inp.accept="image/jpeg,image/png,image/webp,image/gif";inp.multiple=!old;inp.onchange=()=>run(async()=>{
      const files=[...inp.files];if(!files.length)return;
      if(old){if(!confirm("用所选照片替换 "+old.source_key+"？旧图将移入可恢复档案。"))return;const added=await stageImage(files[0],card,"用户手动替换："+files[0].name,"用户手动替换 "+old.source_key);exclude(old,"用户手动替换为 "+added.source_key);await mark();return}
      let n=0;const errors=[];for(const f of files){try{await stageImage(f,card);n++}catch(e){errors.push(f.name+"："+e.message)}}if(n)await mark();status("已保存 "+n+" 张新照片"+(errors.length?"；未添加："+errors.join("；"):"。GitHub Pages 部署后生效。"));
    });inp.click();
  }

  async function prepareUpload(item){
    const f=item.file,exts={"image/jpeg":"jpeg","image/png":"png","image/webp":"webp","image/gif":"gif"};
    if(!f.size||f.size>15*1024*1024||!exts[f.type])throw Error("仅支持不超过15MB的 JPG、PNG、WebP、GIF");
    let width,height;
    try{if(typeof createImageBitmap!=="function")throw Error("fallback");const b=await createImageBitmap(f);width=b.width;height=b.height;b.close()}
    catch{const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error("无法读取图片"));im.src=item.url});width=im.naturalWidth;height=im.naturalHeight}
    return {name:f.name,width,height,content:b64(new Uint8Array(await f.arrayBuffer()))}
  }
  function discardUpload(item,keepUrl=false){const i=uploadQueue.indexOf(item);if(i>=0)uploadQueue.splice(i,1);if(!keepUrl)URL.revokeObjectURL(item.url)}
  function retryUpload(item){if(item.state!=="failed")return;item.state="queued";item.error="";renderVisual();void drainUploads()}
  function queuePhotos(card,files){
    for(const file of files)uploadQueue.push({id:++uploadSeq,card,file,url:URL.createObjectURL(file),state:"queued",error:""});
    renderVisual();status("已加入上传队列 · "+uploadQueue.filter(x=>x.state!=="failed").length+" 张");void drainUploads()
  }
  async function drainUploads(){
    if(uploading||busy||dirty||!uploadQueue.some(x=>x.state==="queued"))return;
    uploading=true;locked(true);
    let saved=0,duplicates=0,failed=0;
    try{
      while(uploadQueue.some(x=>x.state==="queued")){
        const first=uploadQueue.find(x=>x.state==="queued"),batch=[];let bytes=0;
        for(const item of uploadQueue){if(item.state!=="queued"||item.card!==first.card)continue;if(batch.length>=12||batch.length&&bytes+item.file.size>15*1024*1024)break;batch.push(item);bytes+=item.file.size}
        for(const item of batch)item.state="uploading";renderVisual();status("正在上传 "+batch.length+" 张 · 已保存 "+saved+" 张；可继续添加");
        const valid=[],payload=[];
        for(const item of batch){try{payload.push(await prepareUpload(item));valid.push(item)}catch(e){item.state="failed";item.error=e.message||"无法读取";failed++}}
        if(!valid.length){renderVisual();continue}
        try{
          const v=await server("add_photos",{card:first.card,files:payload});
          if(!Array.isArray(v.results)||v.results.length!==valid.length||!Array.isArray(v.published))throw Error("上传返回结果不完整，请重试核对");
          for(let i=0;i<valid.length;i++){const r=v.results[i],item=valid[i];if(r.status==="added"||r.status==="already"){const m=v.published.find(x=>x.source_key===r.source_key&&x.assigned_card_id===item.card);if(!m)throw Error("服务器未确认照片归属");const old=localPreviews.get(r.source_key);if(old)URL.revokeObjectURL(old);localPreviews.set(r.source_key,item.url);discardUpload(item,true);saved++}else{discardUpload(item);duplicates++}}
          applySnapshot(v);$("actions").hidden=false;
        }catch(e){for(const item of valid){if(uploadQueue.includes(item)){item.state="failed";item.error=e.message||"网络错误";failed++}}renderVisual()}
      }
    }finally{uploading=false;locked(false);renderVisual();status("本轮上传完成：已保存 "+saved+" 张"+(duplicates?" · 重复跳过 "+duplicates+" 张":"")+(failed?" · 失败 "+failed+" 张，可在照片上重试":"")+(saved?" · 公开网站部署后生效":""))}
  }
  function pickFiles(card,old){
    if(old)return pickReplacement(card,old);
    if(!token||!data){canEdit(card);return}if((busy&&!uploading)||dirty){status("请先处理当前修改，再添加照片");return}
    const inp=node("input");inp.type="file";inp.accept="image/jpeg,image/png,image/webp,image/gif";inp.multiple=true;inp.onchange=()=>{const files=[...inp.files];if(files.length)queuePhotos(card,files)};inp.click()
  }
  function fillDirectoryTargets(select,placeholder){const prev=select.value;select.replaceChildren();if(placeholder!==null)select.append(opt("",placeholder));if(data){const dirs=window.ENWAN_DIRECTORY.directory(data),buckets=new Map();for(const c of data.cards){const locs=window.ENWAN_DIRECTORY.locations(dirs,c.id),rootNames=[...new Set(locs.map(x=>x.root.id))],first=locs[0],label=rootNames.length>1?"多目录共用 · "+(first?.stage.title||c.category):(first?first.root.title+" / "+first.stage.title:"待归目录");if(!buckets.has(label)){const g=node("optgroup");g.label=label;buckets.set(label,g);select.append(g)}buckets.get(label).append(opt(c.id,c.title))}}if([...select.options].some(o=>o.value===prev))select.value=prev}
  let initialScene=new URLSearchParams(location.search),showWholeLibrary=initialScene.get("all")==="1";
  function refreshDirectoryFilters(view){const dirs=window.ENWAN_DIRECTORY.directory(view),root=$("visual-root"),stage=$("visual-stage"),group=$("visual-group");function fill(s,blank,options){const prev=s.value;s.replaceChildren(opt("",blank));for(const x of options)s.append(opt(x.id,x.title));if([...s.options].some(o=>o.value===prev))s.value=prev}fill(root,"全部",dirs);if(initialScene?.has("side"))root.value=initialScene.get("side");const r=dirs.find(r=>r.id===root.value);fill(stage,"全部阶段",r?.stages||[]);if(initialScene?.has("stage"))stage.value=initialScene.get("stage");const st=r?.stages.find(s=>s.id===stage.value);fill(group,"全部拍摄内容",st?.groups||[]);if(initialScene?.has("module"))group.value=initialScene.get("module");initialScene=null;stage.disabled=!r;group.disabled=!st;return {dirs,...window.ENWAN_DIRECTORY.scope(dirs,root.value,stage.value,group.value)}}
  function chooseScene(root="",stage="",group=""){initialScene=new URLSearchParams({side:root,stage,module:group});showWholeLibrary=false;renderVisual()}
  function renderVisual(){
    const view=data||window.ENWAN_DATA;if(!view){$("visual-summary").textContent="未能读取网站数据，请刷新。";return}
    const directory=refreshDirectoryFilters(view),dir=window.ENWAN_DIRECTORY,editable=!!(token&&data),q=$("visual-search").value.trim().toLowerCase(),only=$("visual-filled").checked;const {root,stage,group}=directory;const path=dir.path(root,stage,group);$("visual-path").textContent=path||"请选择拍摄方与当前阶段";const params=dir.query(root?.id,stage?.id,group?.id);params.set("view","cards");$("preview-scene").href="./#"+params.toString();$("edit-scene").hidden=!stage;$("sidebar-edit").hidden=!stage;$("sidebar-edit").onclick=()=>$("edit-scene").click();$("edit-scene").onclick=()=>{if(switchLibrary("directory")){const el=[...$("tree-content").querySelectorAll("[data-module],[data-stage]")].find(x=>group?x.dataset.module===group.id:x.dataset.stage===stage?.id);el?.scrollIntoView({block:"start",behavior:"smooth"})}};const pick=(id,label,active,fn,sharedInfo)=>{const b=button(label,fn);b.setAttribute("aria-pressed",String(active));if(sharedInfo?.label){b.append(node("span",sharedInfo.label,"shared-mark"));b.title="共用："+sharedInfo.names.join("、")}$(id).append(b)};for(const id of ["admin-scope","admin-stages","admin-modules"])$(id).replaceChildren();pick("admin-scope","全部",!root,()=>chooseScene());for(const r of directory.dirs)pick("admin-scope",r.title,r===root,()=>chooseScene(r.id));$("admin-stages").hidden=!root;$("admin-modules").hidden=!stage;if(root){pick("admin-stages","全部阶段",!stage,()=>chooseScene(root.id));for(const st of root.stages)pick("admin-stages",st.title,stage?.id===st.id,()=>chooseScene(root.id,st.id))}if(stage){pick("admin-modules","全部拍摄内容",!group,()=>chooseScene(root.id,stage.id));for(const m of stage.groups)pick("admin-modules",m.title,group?.id===m.id,()=>chooseScene(root.id,stage.id,m.id),dir.moduleShared(view,directory.dirs,m))}
    const leaves=$("admin-card-leaves");leaves.replaceChildren();leaves.hidden=!group;if(group){leaves.append(node("div","实际参考卡片","sidebar-leaf-title"));for(const id of group.cards){const c=view.cards.find(c=>c.id===id);if(!c)continue;const b=button(c.title,()=>{const target=document.getElementById("card-"+id);if(target)target.scrollIntoView({block:"start",behavior:"smooth"});else{$("visual-search").value="";$("visual-filled").checked=false;renderVisual();document.getElementById("card-"+id)?.scrollIntoView({block:"start",behavior:"smooth"})}});b.append(node("small",c.images.length+" 张"));leaves.append(b)}}
    const visible=[...directory.ids].map(id=>view.cards.find(c=>c.id===id)).filter(c=>c&&(!only||c.images.length||uploadQueue.some(x=>x.card===c.id))&&dir.match(view,directory.dirs,c,q).matches);
    $("visual-summary").textContent=(editable?"已登录 · 操作后自动保存":"预览模式 · 请连接 GitHub")+" · "+visible.length+" 组拍摄内容 / "+visible.reduce((n,c)=>n+dir.match(view,directory.dirs,c,q).indices.length,0)+" 张正式参考图";
    const g=$("visual-cards");g.replaceChildren();liveVisible=[];const sceneOverview=!stage&&!q&&!showWholeLibrary&&!requestedCard;$("select-live").disabled=sceneOverview;$("show-all-photos").hidden=!!stage||showWholeLibrary;if(sceneOverview){const list=node("div",undefined,"scene-picker");for(const r of (root?[root]:directory.dirs)){const section=node("section",undefined,"scene-side");section.append(node("h3",r.title));for(const st of r.stages){const b=button(st.title,()=>chooseScene(r.id,st.id));b.className="scene-choice";section.append(b)}list.append(section)}g.append(list);syncBulk();return}
    for(const c of visible){
      const matching=new Set(dir.match(view,directory.dirs,c,q).indices);
      const card=node("article",undefined,"visual-card");card.id="card-"+c.id;
      const h=node("div",undefined,"visual-head"),label=node("div");const title=node("h3",c.title),shared=dir.shared(directory.dirs,c.id);if(shared.label)title.append(node("span",shared.label,"shared-mark"));label.append(title,node("small",matching.size+" 张参考图"));if(shared.label){const detail=node("small",shared.uses.map(x=>dir.path(x.root,x.stage,x.group)).join("；"),"shared-detail");label.append(detail)}const controls=node("div",undefined,"row");controls.append(button("编辑拍摄说明",()=>openCard(c.id)),button("＋ 添加照片",()=>pickFiles(c.id)));if(c.images.length&&editable){const select=button("全选本组",()=>selectRecords(rows().filter(r=>r.assigned_card_id===c.id&&r.review_status==="approved"&&matching.has(c.images.indexOf(r.path))).map(r=>selectionRecord(r)),liveSelected));select.className="group-select";controls.append(select)}h.append(label,controls);card.append(h);card.append(cardRequirements(view,directory,c));
      
      const photos=node("div",undefined,"photo-grid");
      for(const [i,path] of c.images.entries()){if(!matching.has(i))continue;
        const record=editable?rows().find(r=>r.path===path&&r.assigned_card_id===c.id&&r.review_status==="approved"):null;
        const source=record?.source_key||c.image_notes?.[i]?.source||path.split("/").pop(),tile=node("figure",undefined,"photo-tile"),url=record?imageUrl(record):new URL(path,location.href).href;
        if(url){const img=node("img");img.src=url;img.alt=c.title;img.loading="lazy";img.onerror=()=>{img.alt="照片加载失败"};tile.append(img)}
        
        if(record){const item=selectionRecord(record);liveVisible.push(item);const input=attachCheck(tile,item,liveSelected);tile.classList.add("photo-selectable");tile.onclick=e=>{if(!e.target.closest("button, a, input, label, .photo-select"))input.click()}}else if(!editable){const label=node("label",undefined,"photo-select"),check=node("input");check.type="checkbox";check.setAttribute("aria-label","选择照片 "+source);check.onchange=()=>{check.checked=false;canEdit(c.id)};label.append(check);tile.append(label);tile.classList.add("photo-selectable");tile.onclick=e=>{if(!e.target.closest("button, a, input, label, .photo-select"))check.click()}}
        const actions=node("div",undefined,"photo-actions");const replace=button("替换",()=>{if(canEdit(c.id)&&record)pickFiles(c.id,record)});replace.className="photo-replace";actions.append(replace);tile.append(actions);photos.append(tile);
      }
      for(const item of uploadQueue.filter(x=>x.card===c.id)){const tile=node("figure",undefined,"photo-tile pending-photo"),im=node("img");im.src=item.url;im.alt=item.file.name;tile.append(im,node("figcaption",item.file.name),node("div",item.state==="failed"?"上传失败："+item.error:item.state==="uploading"?"正在上传…":"等待上传","upload-state "+item.state));if(item.state==="failed"){tile.append(button("重试",()=>retryUpload(item)),button("移除",()=>{discardUpload(item);renderVisual()}))}photos.append(tile)}
      const add=button("＋ 添加照片",()=>pickFiles(c.id));add.className="photo-add";photos.append(add);card.append(photos);g.append(card);
    }
    if(!visible.length){const empty=node("div",undefined,"empty-scene");empty.append(node("p",q?"没有匹配的参考图":"此目录尚无参考内容"));if(group&&!q)empty.append(button("添加参考拍摄内容",()=>{$("edit-scene").click()}),button("新建拍摄内容",openNew));g.append(empty)}syncBulk();
  }
  for(const cat of CATS)$("visual-cat").append(opt(cat,cat));
  $("visual-root").onchange=()=>{$("visual-stage").value="";$("visual-group").value="";renderVisual()};$("visual-stage").onchange=()=>{$("visual-group").value="";renderVisual()};$("visual-group").onchange=renderVisual;$("visual-cat").onchange=renderVisual;$("visual-search").oninput=renderVisual;$("visual-filled").onchange=renderVisual;$("visual-new").onclick=openNew;$("show-all-photos").onclick=()=>{showWholeLibrary=true;renderVisual()};
  $("add-image").onclick=()=>run(async()=>{const f=$("upload").files[0],card=$("upload-card").value;if(!f||!card)throw Error("请选择图片和动作卡");await stageImage(f,card,$("description").value.trim(),$("reason").value.trim());$("upload").value="";await mark()});
  async function publishChanges(){if(!dirty)return;for(const t of data.stages.flatMap(s=>s.items))t.reference_ids=[];validateTasks(data);if(data.cards.some(c=>!c.title?.trim()||!c.prompt?.trim()||!c.camera?.trim()||!CATS.includes(c.category)))throw Error("请填写完整的动作卡");const v=await server("save",{head,data,groups});head=v.head;baseTree=v.baseTree;for(const x of staged.values())URL.revokeObjectURL(x.url);staged.clear();dirty=false;render();status("已保存至仓库 · 前台将在网站部署完成后更新。");$("actions").hidden=false;syncUndo();}
  $("publish").onclick=()=>run(publishChanges);

  let taskDraft=false,taskSelected="";
  const phases=v=>v.stages.filter(s=>/^S\d+$/.test(s.id)), flatTasks=v=>v.stages.flatMap(s=>s.items.map(t=>({t,s}))), viewData=()=>data||window.ENWAN_DATA;
  function validateTasks(v){const all=flatTasks(v),ids=new Set(all.map(x=>x.t.id));if(ids.size!==all.length)throw Error("拍摄任务编号重复");for(const {t,s} of all){if(!t.title?.trim()||!["必拍","选拍"].includes(t.priority)||!["all","bride","groom"].includes(t.side))throw Error("无效拍摄任务："+t.id);if(!/^S\d+$/.test(s.id)){if(!phases(v).some(p=>p.id===t.phase_id)||t.parent_id&&!phases(v).some(p=>p.id===t.phase_id&&p.items.some(x=>x.id===t.parent_id)))throw Error("详细拍摄点归属无效："+t.id)}}}
  function parentOptions(v,phase,current){const sel=$("tparent");sel.replaceChildren(opt("","不指定主任务（阶段内独立详细点）"));for(const t of phases(v).find(s=>s.id===phase)?.items||[])sel.append(opt(t.id,t.title+" · "+t.id));sel.value=current||"";}

  function renderCardDirectoryPicker(){const host=$("card-directory-picker"),select=$("cdirs");host.replaceChildren();for(const bucket of select.querySelectorAll("optgroup")){const sec=node("section",undefined,"directory-check-group");sec.append(node("h4",bucket.label));for(const option of bucket.children){const label=node("label",undefined,"check-row"),input=node("input");input.type="checkbox";input.checked=option.selected;input.onchange=()=>{option.selected=input.checked};label.append(input,node("span",option.textContent));sec.append(label)}host.append(sec)}}
  function renderReferencePicker(v){const host=$("dir-card-picker"),select=$("dir-cards"),q=$("dir-card-search").value.trim().toLowerCase();host.replaceChildren();const selected=[...select.options].filter(o=>o.selected).length;host.append(node("p","已选择 "+selected+" 组","picker-count"));for(const option of [...select.options].sort((a,b)=>Number(b.selected)-Number(a.selected))){if(q&&!option.textContent.toLowerCase().includes(q))continue;const c=v.cards.find(c=>c.id===option.value);if(!c)continue;const label=node("label",undefined,"reference-choice"),input=node("input");input.type="checkbox";input.checked=option.selected;input.onchange=()=>{option.selected=input.checked;host.querySelector(".picker-count").textContent="已选择 "+[...select.options].filter(o=>o.selected).length+" 组";label.classList.toggle("chosen",input.checked)};label.classList.toggle("chosen",input.checked);label.append(input);const thumb=c.images[0];if(thumb){const img=node("img");img.src=new URL(thumb,location.href).href;img.alt="";img.loading="lazy";label.append(img)}else label.append(node("span","暂无图","picker-thumb-empty"));const info=node("span",undefined,"picker-label");info.append(node("strong",c.title),node("small",c.images.length+" 张参考图"));label.append(info);host.append(label)}}
  $("dir-card-search").oninput=()=>renderReferencePicker(viewData());
  $("close-directory").onclick=()=>$("directory-dialog").close();
  let targetOperation="",targetId="",targetPath="";
  function renderTargetPicker(){const host=$("target-list"),q=$("target-search").value.trim().toLowerCase(),v=viewData(),dirs=window.ENWAN_DIRECTORY.directory(v),dir=window.ENWAN_DIRECTORY;host.replaceChildren();for(const r of dirs){const root=node("section",undefined,"target-root");root.append(node("h3",r.title));for(const st of r.stages){const stage=node("details",undefined,"target-stage");stage.open=!!q||st.id===$("visual-stage").value;stage.append(node("summary",st.title));let count=0;for(const m of st.groups){const section=node("div",undefined,"target-module"),path=dir.path(r,st,m);section.append(node("h4",m.title));let n=0;for(const id of m.cards){const c=v.cards.find(c=>c.id===id);if(!c||q&&!(path+" "+c.title).toLowerCase().includes(q))continue;const b=button("",()=>{targetId=id;targetPath=path+" / "+c.title;$("target-choice").textContent=targetPath;$("target-confirm").disabled=false;host.querySelectorAll(".target-option").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.card===id)))});b.className="target-option";b.dataset.card=id;b.setAttribute("aria-pressed",String(targetId===id));if(c.images[0]){const im=node("img");im.src=new URL(c.images[0],location.href).href;im.alt="";im.loading="lazy";b.append(im)}const label=node("span",undefined,"picker-label");label.append(node("strong",c.title),node("small",c.images.length+" 张参考图"));b.append(label);section.append(b);n++}if(n){stage.append(section);count+=n}}if(count)root.append(stage)}if(root.children.length>1)host.append(root)}if(!host.children.length)host.append(node("p","没有匹配的拍摄内容"))}
  function openTargetPicker(operation){if(busy||dirty||!data||!selectedMap().size)return;targetOperation=operation;targetId="";targetPath="";$("target-title").textContent=operation==="move"?"移动照片到…":"恢复照片到…";$("target-context").textContent="已选 "+selectedMap().size+" 张照片 · 选择一个具体拍摄内容";$("target-search").value="";$("target-choice").textContent="请选择目标拍摄内容";$("target-confirm").textContent=operation==="move"?"确认移动":"确认恢复";$("target-confirm").disabled=true;renderTargetPicker();$("target-dialog").showModal()}
  $("target-search").oninput=renderTargetPicker;$("close-target").onclick=()=>$("target-dialog").close();$("target-confirm").onclick=()=>{if(!targetId||busy||dirty||!data)return;$("bulk-target").value=targetId;$("target-dialog").close();requestBatch(targetOperation)};
  function directorySelection(v){for(const root of v?.reference_directory||[]){const stage=root.stages.find(s=>s.id===$("dir-stage").value);if(stage)return {root,stage,group:stage.groups.find(g=>g.id===$("dir-group").value)}}return {}}
  function renderDirectoryEditor(reset=false){
    const v=viewData();if(!v)return;const ds=$("dir-stage"),dg=$("dir-group"),oldStage=ds.value,oldGroup=reset?"":dg.value;
    ds.replaceChildren();for(const r of v.reference_directory||[])for(const st of r.stages)ds.append(opt(st.id,r.title+" / "+st.title));
    if([...ds.options].some(o=>o.value===oldStage))ds.value=oldStage;
    const {root,stage}=directorySelection(v);dg.replaceChildren(...(stage?.groups||[]).map(g=>{const common=window.ENWAN_DIRECTORY.moduleShared(v,v.reference_directory,g);return opt(g.id,g.title+(common.label?" · "+common.label:""))}));if([...dg.options].some(o=>o.value===oldGroup))dg.value=oldGroup;
    const {group}=directorySelection(v);$("dir-title").value=stage?.title||"";$("dir-group-title").value=group?.title||"";
    const dest=$("dir-destination");dest.replaceChildren(...(root?.stages||[]).map(st=>opt(st.id,st.title)));if(stage)dest.value=stage.id;
    const dirs=window.ENWAN_DIRECTORY.directory(v);$("dir-cards").replaceChildren(...v.cards.map(c=>{const shared=window.ENWAN_DIRECTORY.shared(dirs,c.id);const o=opt(c.id,c.title+(shared.label?" · "+shared.label:""));o.selected=!!group?.cards.includes(c.id);return o}));renderReferencePicker(v);
    $("dir-info").textContent=group?group.original_ids.length+" 个原版项目 · "+group.cards.length+" 张动作卡":"本阶段暂无模块";$("dir-original").replaceChildren(...(group?.original_ids||[]).map(id=>opt(id,v.flow_layout.groups.find(g=>g.id===id)?.title||id)));$("dir-original-dest").replaceChildren(...(root?.stages||[]).flatMap(st=>st.groups.filter(m=>m!==group).map(m=>opt(m.id,st.title+" / "+m.title))));$("dir-move-original").disabled=!group||!group.original_ids.length||!$("dir-original-dest").options.length;$("dir-new").disabled=!stage;$("dir-delete").disabled=!group||!!group.original_ids.length||!!group.cards.length;const merge=$("dir-merge-target");merge.replaceChildren(...(root?.stages||[]).flatMap(st=>st.groups.filter(m=>m!==group).map(m=>opt(m.id,st.title+" / "+m.title))));$("dir-merge").disabled=!group||!merge.options.length;
    $("dir-rename").disabled=!stage;for(const id of ["dir-save","dir-up","dir-down"])$(id).disabled=!group;
    if(group){$("dir-up").disabled=stage.groups.indexOf(group)===0;$("dir-down").disabled=stage.groups.indexOf(group)===stage.groups.length-1}
  }
  function directoryEditAllowed(){if(busy||dirty){status("请先完成当前保存");return false}return canEdit()}
  function syncDirectoryFlow(v){
    const originals=v.stages.filter(st=>st.id.startsWith("L-")),all=originals.flatMap(st=>st.items),byGroup=new Map();
    for(const t of all){const k="G-"+t.id.replace(/-\d+$/,"");if(!byGroup.has(k))byGroup.set(k,[]);byGroup.get(k).push(t)}
    const assigned=new Set(),rank=new Map();let i=0;
    for(const r of v.reference_directory)for(const st of r.stages){
      const fs=originals.find(s=>s.id==="L-"+st.id);if(!fs)throw Error("阶段映射异常");
      fs.title="原流程 · "+r.title+" · "+st.title;
      fs.items=st.groups.flatMap(m=>m.original_ids.flatMap(id=>{if(assigned.has(id))throw Error("原版项目重复");assigned.add(id);rank.set(id,i++);const meta=v.flow_layout.groups.find(g=>g.id===id);if(!meta)throw Error("原版项目映射异常");meta.stage_id=fs.id;return byGroup.get(id)||[]}));
    }
    if([...byGroup.keys()].some(id=>!assigned.has(id)))throw Error("存在未归类原版项目");
    v.flow_layout.groups.sort((a,b)=>(rank.get(a.id)??999)-(rank.get(b.id)??999));
  }
  $("dir-stage").onchange=()=>renderDirectoryEditor(true);$("dir-group").onchange=()=>renderDirectoryEditor();
  $("dir-rename").onclick=()=>{if(!directoryEditAllowed())return;const {root,stage}=directorySelection(data),title=$("dir-title").value.trim();if(!stage||!title){status("请输入阶段名称");return}if(root.stages.some(st=>st!==stage&&st.title===title)){status("同一拍摄方的阶段名称不能重复");return}stage.title=title;syncDirectoryFlow(data);mark()};
  $("dir-save").onclick=()=>{
    if(!directoryEditAllowed())return;const {root,stage,group}=directorySelection(data),title=$("dir-group-title").value.trim();if(!group||!title){status("请输入模块名称");return}const dest=root.stages.find(st=>st.id===$("dir-destination").value);if(!dest)return;
    const selected=[...$("dir-cards").selectedOptions].map(o=>o.value);
    if(dest.groups.some(g=>g!==group&&g.title===title)){status("目标阶段已有同名模块");return}
    const allGroups=data.reference_directory.flatMap(r=>r.stages.flatMap(st=>st.groups));if(data.cards.some(c=>!selected.includes(c.id)&&!allGroups.some(g=>g!==group&&g.cards.includes(c.id)))){status("有动作卡将失去全部目录归属，请先在其他模块中添加这些卡");return}
    group.title=title;group.cards=[...group.cards.filter(id=>selected.includes(id)),...selected.filter(id=>!group.cards.includes(id))];
    if(dest!==stage){stage.groups=stage.groups.filter(g=>g!==group);dest.groups.push(group);$("dir-stage").value=dest.id;$("dir-group").append(opt(group.id,group.title));$("dir-group").value=group.id;initialScene=new URLSearchParams({side:root.id,stage:dest.id,module:group.id})}
    syncDirectoryFlow(data);mark();
  };
  function selectEditedModule(root,stage,group){$("dir-stage").value=stage.id;renderDirectoryEditor();if(group){$("dir-group").value=group.id;renderDirectoryEditor()}initialScene=new URLSearchParams({side:root.id,stage:stage.id,module:group?.id||""});showWholeLibrary=false}
  $("dir-new").onclick=()=>{if(!directoryEditAllowed())return;const {root,stage}=directorySelection(data);const title=$("dir-new-title").value.trim();if(!stage||!title){status("请输入新三级目录名称");return}if(stage.groups.some(g=>g.title===title)){status("本阶段已有同名三级目录");return}const id="M-custom-"+crypto.randomUUID();const group={id,title,original_ids:[],cards:[]};stage.groups.push(group);$("dir-new-title").value="";selectEditedModule(root,stage,group);syncDirectoryFlow(data);mark()};
  $("dir-delete").onclick=()=>{if(!directoryEditAllowed())return;const {root,stage,group}=directorySelection(data);if(!group||group.original_ids.length||group.cards.length){status("请先移走原版拍摄项目和参考内容，或使用合并目录");return}if(!confirm("删除空目录「"+group.title+"」？"))return;stage.groups=stage.groups.filter(g=>g!==group);selectEditedModule(root,stage,stage.groups[0]);syncDirectoryFlow(data);mark()};
  $("dir-merge").onclick=()=>{if(!directoryEditAllowed())return;const {root,stage,group}=directorySelection(data),targetId=$("dir-merge-target").value;const destStage=root?.stages.find(st=>st.groups.some(m=>m.id===targetId)),dest=destStage?.groups.find(m=>m.id===targetId);if(!group||!dest||group===dest)return;if(!confirm("将「"+group.title+"」合并到「"+destStage.title+" / "+dest.title+"」？原版拍摄项目、参考内容和照片将全部保留，只移除原目录。"))return;window.ENWAN_DIRECTORY.mergeProjects(dest,group);dest.cards=[...new Set([...dest.cards,...group.cards])];stage.groups=stage.groups.filter(g=>g!==group);selectEditedModule(root,destStage,dest);syncDirectoryFlow(data);mark()};
  function shiftDirectoryGroup(delta){if(!directoryEditAllowed())return;const {stage,group}=directorySelection(data);if(!group)return;const i=stage.groups.indexOf(group),j=i+delta;if(j<0||j>=stage.groups.length)return;[stage.groups[i],stage.groups[j]]=[stage.groups[j],stage.groups[i]];syncDirectoryFlow(data);mark()}
  $("dir-up").onclick=()=>shiftDirectoryGroup(-1);$("dir-down").onclick=()=>shiftDirectoryGroup(1);
  $("dir-move-original").onclick=()=>{if(!directoryEditAllowed())return;const {root,group}=directorySelection(data);if(!group)return;const id=$("dir-original").value,dest=root.stages.flatMap(st=>st.groups).find(m=>m.id===$("dir-original-dest").value);if(!dest||dest===group||!group.original_ids.includes(id))return;group.original_ids=group.original_ids.filter(x=>x!==id);dest.original_ids.push(id);const inherited=data.original_reference_directory?.flatMap(r=>r.stages.flatMap(st=>st.groups)).find(g=>g.id===id)?.cards||[],explicit=Object.entries(requirementShotMap[id.replace("G-L-","")]||{}).filter(([_,n])=>n.length).map(([c])=>c);for(const m of root.stages.flatMap(st=>st.groups)){if(m.reference_shots){delete m.reference_shots[id];if(!Object.keys(m.reference_shots).length)delete m.reference_shots}}dest.cards=[...new Set([...dest.cards,...[...inherited,...explicit].filter(x=>data.cards.some(c=>c.id===x))])];syncDirectoryFlow(data);mark()};
  // Per-shot mapping reviewed against original project text; scoped by current module.
  const requirementShotMap={"groom-1":{"A50":[1,2,3,4],"A63":[1,2,4]},"groom-2":{"A50":[1,2,3],"A51":[4]},"groom-3":{"A51":[1,2,3,4,5,6,7],"A65":[],"A62":[5]},"groom-4":{"A52":[1,2,4,5],"A30":[3,4,5]},"groom-6":{"A37":[1,2,3,4,5,6],"A02":[2,3,4,6]},"groom-7":{"A38":[1,2,3,4,5,6],"A34":[2,3,4]},"groom-8":{"A53":[1,2,3],"A62":[2]},"groom-9":{"A39":[1,2,3,5],"A26":[4]},"groom-11":{"A41":[1,2,3,4,5],"A02":[4]},"groom-15":{"A08":[1,2,3]},"groom-16":{"A54":[1,2,3,4,5,6,7,8],"A63":[7,8]},"groom-20":{"A56":[1,2,3],"A05":[1,2,4]},"groom-23":{"A54":[1,2,3,4,5,6,7,8],"A63":[7,8]},"groom-25":{"A55":[1,2,3,4],"A05":[4]},"groom-27":{"A61":[1,2,3,4],"A09":[1,3],"A10":[1,4],"A11":[1,4],"A12":[1],"A13":[1],"A14":[1,4],"A15":[1],"A16":[1],"A17":[1],"A28":[],"A32":[1],"A62":[2,3]},"groom-29":{"A54":[1,2,3,4,5,6,7,8],"A63":[7,8]},"groom-30":{"A73":[1,2,3,4],"A54":[1]},"groom-31":{"A31":[1,2,3],"A64":[3]},"groom-32":{"A31":[1,2,3,4,5,6],"A64":[1,4]},"groom-33":{"A59":[1,2,3,4,5],"A18":[2,3],"A19":[2,3],"A20":[5],"A21":[5],"A22":[2,3],"A23":[],"A35":[],"A24":[4],"A62":[]},"bride-1":{"A50":[1,2,3,4],"A63":[1,2,4]},"bride-2":{"A50":[1,2,3],"A51":[4]},"bride-3":{"A51":[1,2,3,4,5,6,7],"A65":[],"A62":[5]},"bride-4":{"A52":[1,3,4,5,6],"A30":[1,2,4]},"bride-5":{"A43":[1,2,3,4,5],"A30":[3],"A65":[1,3,4]},"bride-7":{"A44":[1,2,3],"A45":[1,2,3],"A34":[2],"A30":[3],"A65":[3]},"bride-9":{"A66":[1,2,3],"A62":[2]},"bride-10":{"A67":[1,2,3,4],"A30":[1,3,4]},"bride-11":{"A46":[1,2,3,4],"A34":[1,4]},"bride-13":{"A60":[1,2,3,4],"A26":[]},"bride-16":{"A48":[1,2,3,4],"A02":[3]},"bride-20":{"A56":[1,2,3,4],"A05":[1,4]},"bride-22":{"A49":[1,2,3,4],"A48":[4]},"bride-24":{"A31":[1,2,3],"A64":[3]},"bride-25":{"A31":[1,2,3,4,5],"A64":[1,4]},"bride-26":{"A59":[1,2,3,4,5],"A18":[2,3],"A19":[2,3],"A20":[5],"A21":[5],"A22":[2,3],"A23":[],"A35":[],"A45":[],"A24":[4],"A62":[]},"groom-22":{"A49":[1,2,3,4,5,6],"A48":[6]},"groom-14":{"A72":[1,2,3,4],"A54":[4]}};
  function cardRequirements(v,directory,c){const dir=window.ENWAN_DIRECTORY,legacy=new Map((v.original_reference_directory||[]).flatMap(r=>r.stages.flatMap(st=>st.groups.map(g=>[g.id,g.cards])))),all=flatTasks(v),meta=new Map((v.flow_layout?.groups||[]).map(g=>[g.id,g]));const contexts=dir.locations(directory.dirs,c.id).filter(x=>(!directory.root||x.root.id===directory.root.id)&&(!directory.stage||x.stage.id===directory.stage.id)&&(!directory.group||x.group.id===directory.group.id));const container=node("div",undefined,"card-requirements");let count=0;
    for(const x of contexts){const section=node("section",undefined,"card-requirement-context");if(contexts.length>1)section.append(node("h4",dir.path(x.root,x.stage,x.group),"requirement-path"));let n=0;for(const id of dir.projectIds(x.group)){const g=meta.get(id);if(!g)continue;const map=requirementShotMap[id.replace("G-L-","")],nums=map?.[c.id];if(map?!nums?.length:!legacy.get(id)?.includes(c.id))continue;const tasks=all.filter(({t})=>"G-"+t.id.replace(/-\d+$/,"")===id&&(!map||nums.includes(Number(t.id.split("-").pop())))&&dir.includesShot(x.group,id,t.id)).map(({t})=>t);if(!tasks.length)continue;const block=node("div",undefined,"requirement-project");block.dataset.project=id;block.append(node("h4",g.title));const ul=node("ul");for(const t of tasks){const li=node("li");li.dataset.task=t.id;li.append(node("span",t.priority,"requirement-priority "+(t.priority==="必拍"?"required":"optional")));const text=node("div",undefined,"requirement-text");text.append(node("span",shortTaskTitle(v,t)));if(t.source_tip)text.append(node("small",t.source_tip));li.append(text);ul.append(li);n++;count++}block.append(ul);section.append(block)}if(n)container.append(section);else if(contexts.length>1){section.append(node("p","辅助参考，未有直接对应的原版拍摄要点。","muted"));container.append(section)}}
    const header=node("div",undefined,"card-requirements-heading");header.append(node("strong","对应拍摄要求"));if(!count)header.append(node("small","辅助参考 · 未有直接对应的原版拍摄要点"));container.prepend(header);return container;
  }
  function originalGroup(v,t){return (v.flow_layout?.groups||[]).find(g=>g.id==="G-"+t.id.replace(/-\d+$/,""))}
  function shortTaskTitle(v,t){const g=originalGroup(v,t),prefix=g&&g.title+"：";return prefix&&t.title.startsWith(prefix)?t.title.slice(prefix.length).trim():t.title}
  function renderTasks(){const v=viewData();if(!v)return;const all=flatTasks(v),q=$("task-search").value.trim().toLowerCase(),sel=$("task-select");sel.replaceChildren();const sections=new Map();for(const {t,s} of all.filter(({t,s})=>t.review_status!=="merged"&&(!q||(t.id+" "+t.title+" "+s.title).toLowerCase().includes(q)))){const g=originalGroup(v,t),key=g?.id||s.id;if(!sections.has(key)){const group=node("optgroup");group.label=g?s.title.replace(/^原流程 · /,"")+" / "+g.title:s.title;sections.set(key,group);sel.append(group)}sections.get(key).append(opt(t.id,shortTaskTitle(v,t)))}if(!taskDraft){if(![...sel.options].some(o=>o.value===taskSelected))taskSelected=sel.options[0]?.value||"";sel.value=taskSelected;}const item=all.find(x=>x.t.id===taskSelected),t=taskDraft?null:item?.t;$("task-form").hidden=!taskDraft&&!t;if(!taskDraft&&!t)return;const isDetail=!!item&&!taskDraft&&!/^S\d+$/.test(item.s.id);$("tphase").replaceChildren(...(isDetail?[item.s]:taskDraft?phases(v).filter(s=>s.id==="S10"):phases(v)).map(s=>opt(s.id,s.title)));$("tphase").value=t?(item.s.id):"S10";$("ttitle").value=t?shortTaskTitle(v,t):"";$("tpriority").value=t?.priority||"选拍";$("tside").value=t?.side||"all";parentOptions(v,$("tphase").value,t?.parent_id);$("tparent").disabled=true;$("tphase").disabled=isDetail;$("tside").disabled=isDetail;$("task-info").textContent=taskDraft?"新主任务（将生成新 ID）":(isDetail?"原版详细拍摄点":"主任务");for(const id of ["task-up","task-down","task-delete"])$(id).disabled=taskDraft}
  $("task-search").oninput=()=>{taskDraft=false;renderTasks()};$("task-select").onchange=()=>{taskDraft=false;taskSelected=$("task-select").value;renderTasks()};$("tphase").onchange=()=>parentOptions(viewData(),$("tphase").value,"");
  $("task-new").onclick=()=>{if(!canEdit())return;taskDraft=true;taskSelected="";renderTasks();$("ttitle").focus()};
  $("task-save").onclick=()=>{if(!canEdit())return;const title=$("ttitle").value.trim(),phase=$("tphase").value,stage=data.stages.find(s=>s.id===phase);if(!title||!stage)return alert("请填写任务名称和阶段");let item=flatTasks(data).find(x=>x.t.id===taskSelected),t=item?.t;if(taskDraft){t={id:"T-"+Date.now()+"-"+Math.random().toString(36).slice(2,8),title,priority:"选拍",side:"all",reference_ids:[],review_status:"technical"};stage.items.push(t)}else if(!t)return;const isDetail=!taskDraft&&!/^S\d+$/.test(item.s.id);if(isDetail){/* preserve original grouping metadata */}else if(!taskDraft&&item.s.id!==phase){item.s.items=item.s.items.filter(x=>x!==t);stage.items.push(t);for(const {t:x} of flatTasks(data))if(x.parent_id===t.id)x.phase_id=phase}const group=originalGroup(data,t),prefix=group&&group.title+"：";const storedTitle=prefix&&t.title.startsWith(prefix)&&!title.startsWith(prefix)?prefix+" "+title:title;Object.assign(t,{title:storedTitle,priority:$("tpriority").value,side:$("tside").value,reference_ids:[]});taskDraft=false;taskSelected=t.id;$("task-search").value="";validateTasks(data);mark()};
  function moveTask(delta){if(!canEdit()||taskDraft)return;const item=flatTasks(data).find(x=>x.t.id===taskSelected);if(!item)return;const arr=item.s.items,i=arr.indexOf(item.t),n=i+delta;if(n<0||n>=arr.length)return;if(!/^S\d+$/.test(item.s.id)&&arr[n].id.replace(/-\d+$/,"")!==item.t.id.replace(/-\d+$/,""))return alert("原版顺序保持不变，仅可调整同组内要点");[arr[i],arr[n]]=[arr[n],arr[i]];mark()}
  $("task-up").onclick=()=>moveTask(-1);$("task-down").onclick=()=>moveTask(1);
  $("task-delete").onclick=()=>{if(!canEdit()||taskDraft)return;const item=flatTasks(data).find(x=>x.t.id===taskSelected);if(!item)return;if(flatTasks(data).some(x=>x.t.parent_id===item.t.id))return alert("先移动此任务的详细拍摄点");if(!confirm("删除任务："+item.t.title+"？本机项目中此任务的历史完成状态会失效。"))return;item.s.items=item.s.items.filter(x=>x!==item.t);taskSelected="";mark()};
  $("tab-live").onclick=()=>switchLibrary("live");$("tab-directory").onclick=()=>switchLibrary("directory");$("tab-trash").onclick=()=>switchLibrary("trash");$("bulk-target").onchange=syncBulk;$("bulk-clear").onclick=()=>{selectedMap().clear();libraryMode==="trash"?renderImages():renderVisual()};$("select-live").onclick=()=>selectRecords(liveVisible,liveSelected);$("select-trash-page").onclick=()=>selectRecords(trashPage,trashSelected);$("select-trash-all").onclick=()=>selectRecords(trashVisible,trashSelected);$("bulk-delete").onclick=()=>requestBatch("delete");$("bulk-move").onclick=()=>openTargetPicker("move");$("bulk-restore").onclick=()=>openTargetPicker("restore");$("bulk-purge").onclick=requestPurge;$("trash-import").onclick=()=>{if(!busy&&!dirty&&data&&token)$("trash-docs").click()};$("trash-docs").onchange=()=>{const files=[...$("trash-docs").files];$("trash-docs").value="";if(files.length)run(()=>importOriginalDocs(files))};treeEditor=window.ENWAN_TREE_EDITOR({data:viewData,head:()=>head,editable:()=>!!(data&&token&&!dirty&&!busy&&!uploading),connect:()=>canEdit(),projectCards:id=>[...new Set([...(data||window.ENWAN_DATA).original_reference_directory.flatMap(r=>r.stages.flatMap(st=>st.groups)).find(g=>g.id===id)?.cards||[],...Object.entries(requirementShotMap[id.replace("G-L-","")]||{}).filter(([_,n])=>n.length).map(([c])=>c)])].filter(id=>viewData().cards.some(c=>c.id===id)),showPhotos:(r,st,m,c)=>{if(!switchLibrary("live"))return;$("visual-search").value="";$("visual-filled").checked=false;chooseScene(r,st,m);document.getElementById("card-"+c)?.scrollIntoView({block:"start",behavior:"smooth"})},save:async(draft,baseHead)=>{if(!data||!token||busy||dirty||uploading)throw Error("请完成连接及当前保存");if(head!==baseHead)throw Error("目录编辑期间仓库数据已变更，请撤销并重新读取");window.ENWAN_DIRECTORY.applyDraft(structuredClone(data),draft);locked(true);try{const v=await server("save_directory",{head:baseHead,draft});if(!v.data||!v.head)throw Error("保存结果不完整");applySnapshot({...v,index,groups,published});status("目录已保存至仓库 · 前台部署后更新。")}finally{locked(false)}}});updateTargetOptions();renderTasks();renderDirectoryEditor();renderVisual();if(new URLSearchParams(location.search).get("view")==="directory")switchLibrary("directory");if(window.ENWAN_DATA)status("已加载照片。连接 GitHub 后可批量操作。");focusRequested();
  $("auth").hidden=true;$("auth").open=false;
  async function connect(){try{await loginComplete();$("connect-retry").hidden=true;status("已自动连接 GitHub · 本机授权已记住")}catch(e){if(!data){const expired=e.status===401||!direct;$("auth").hidden=!expired;$("auth").open=expired;$("connect-retry").hidden=expired;if(!expired)throw Error("已保留本机授权；自动读取失败，可直接重试连接："+e.message);}throw e}}
  $("connect-retry").onclick=()=>{if(!direct){const saved=storedCredential();if(saved){try{setConnection(saved)}catch(e){status(e.message);return}}else{$("auth").hidden=false;$("auth").open=true;return}}run(connect)};
  $("show-auth").onclick=()=>{if(busy)return;$("auth").hidden=false;$("auth").open=true;$("admin-password").focus()};
  const remembered=storedCredential();if(remembered){try{setConnection(remembered);$("show-auth").hidden=true;run(connect)}catch(e){$("connect-retry").hidden=false;status("无法读取本机授权，点击重试或管理授权。");$("show-auth").hidden=false}}else{$("show-auth").hidden=false;status("预览模式 · 如需修改照片或目录，请连接管理授权。")}
  window.addEventListener("beforeunload",e=>{if(dirty||uploadQueue.length||treeEditor?.changed()){e.preventDefault();e.returnValue=""}});
})();
