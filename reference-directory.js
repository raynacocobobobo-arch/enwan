'use strict';
(function(){
  function directory(data){
    const valid=new Set(data.cards.map(c=>c.id));
    const roots=(data.reference_directory||[]).map(r=>({...r,stages:r.stages.map(s=>({...s,groups:s.groups.map(g=>({...g,cards:[...new Set(g.cards.filter(id=>valid.has(id)))]}))}))}));
    const mapped=new Set(roots.flatMap(r=>r.stages.flatMap(s=>s.groups.flatMap(g=>g.cards))));
    const extra=data.cards.filter(c=>!mapped.has(c.id)).map(c=>c.id);
    if(extra.length){const root=roots[0];if(root)root.stages.push({id:'unassigned',title:'待归目录',groups:[{id:'unassigned-group',title:'未归目录动作卡',cards:extra}]})}
    return roots;
  }
  function ids(roots,root='',stage='',group=''){return new Set(roots.filter(r=>!root||r.id===root).flatMap(r=>r.stages.filter(s=>!stage||s.id===stage).flatMap(s=>s.groups.filter(g=>!group||g.id===group).flatMap(g=>g.cards))))}
  function locations(roots,id){return roots.flatMap(r=>r.stages.flatMap(s=>s.groups.filter(g=>g.cards.includes(id)).map(g=>({root:r,stage:s,group:g}))))}
  function add(data,groupId,cardId){for(const r of data.reference_directory||[])for(const s of r.stages)for(const g of s.groups)if(g.id===groupId&&!g.cards.includes(cardId)){g.cards.push(cardId);return}}
  function path(root,stage,group){return [root?.title,stage?.title,group?.title].filter(Boolean).join(' / ')}
  function scope(roots,rootId='',stageId='',groupId=''){const root=roots.find(r=>r.id===rootId),stage=root?.stages.find(s=>s.id===stageId),group=stage?.groups.find(g=>g.id===groupId);return {root,stage,group,ids:ids(roots,root?.id||'',stage?.id||'',group?.id||'')}}
  function match(data,roots,c,q){q=q.trim().toLowerCase();const text=[c.title,c.category,c.prompt,c.camera,c.applicable_when,...locations(roots,c.id).map(x=>path(x.root,x.stage,x.group))].join(' ').toLowerCase();const whole=!q||text.includes(q);const indices=c.images.map((_,i)=>i).filter(i=>whole||(c.image_notes?.[i]?.reason||'').toLowerCase().includes(q));return {matches:whole||indices.length>0,whole,indices}}
  function query(root,stage,group){const p=new URLSearchParams();if(root)p.set('side',root);if(stage)p.set('stage',stage);if(group)p.set('module',group);return p}
  function shared(roots,id){const uses=locations(roots,id);return {uses,common:uses.length>1,both:new Set(uses.map(x=>x.root.id)).size>1,label:uses.length>1?(new Set(uses.map(x=>x.root.id)).size>1?'男女共用':'多场景共用'):''}}
  function moduleShared(data,roots,module){const cards=module.cards.map(id=>data.cards.find(c=>c.id===id)).filter(Boolean);const common=cards.filter(c=>shared(roots,c.id).common);const both=common.filter(c=>shared(roots,c.id).both);return {total:cards.length,count:common.length,both:both.length,label:!common.length?'':common.length===cards.length?'共用镜头':'含共用镜头',names:common.map(c=>c.title)}}
  function projectIds(m){return [...new Set([...(m.original_ids||[]),...Object.keys(m.reference_shots||{})])]}
  function includesShot(m,id,taskId){const n=m.reference_shots?.[id];return !n||n.includes(Number(taskId.split('-').pop()))}
  function mergeProjects(dest,src){const ids=[...new Set([...projectIds(dest),...projectIds(src)])],scopes={};for(const id of ids){const a=projectIds(dest).includes(id),b=projectIds(src).includes(id),x=dest.reference_shots?.[id],y=src.reference_shots?.[id];if(a&&!x||b&&!y)continue;scopes[id]=[...new Set([...(x||[]),...(y||[])])].sort((a,b)=>a-b)}dest.original_ids=[...new Set([...(dest.original_ids||[]),...(src.original_ids||[])])];if(Object.keys(scopes).length)dest.reference_shots=scopes;else delete dest.reference_shots}
  window.ENWAN_DIRECTORY={directory,ids,locations,add,path,scope,match,query,shared,moduleShared,projectIds,includesShot,mergeProjects};
})();
