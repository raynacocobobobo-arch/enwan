'use strict';
(function(){
  function directory(data){
    const valid=new Set(data.cards.map(c=>c.id));
    const roots=(data.reference_directory||[]).map(r=>({...r,stages:r.stages.map(s=>({...s,groups:s.groups.map(g=>({...g,cards:[...new Set(g.cards.filter(id=>valid.has(id)))]}))}))}));
    const mapped=new Set(roots.flatMap(r=>r.stages.flatMap(s=>s.groups.flatMap(g=>g.cards))));
    const extra=data.cards.filter(c=>!mapped.has(c.id)).map(c=>c.id);
    if(extra.length){let root=roots.find(r=>r.id==='creative');if(!root){root={id:'creative',title:'创意拍摄补充',stages:[]};roots.push(root)}root.stages.push({id:'unassigned',title:'待归目录',groups:[{id:'unassigned-group',title:'未归目录动作卡',cards:extra}]})}
    return roots;
  }
  function ids(roots,root='',stage='',group=''){return new Set(roots.filter(r=>!root||r.id===root).flatMap(r=>r.stages.filter(s=>!stage||s.id===stage).flatMap(s=>s.groups.filter(g=>!group||g.id===group).flatMap(g=>g.cards))))}
  function locations(roots,id){return roots.flatMap(r=>r.stages.flatMap(s=>s.groups.filter(g=>g.cards.includes(id)).map(g=>({root:r,stage:s,group:g}))))}
  function add(data,groupId,cardId){for(const r of data.reference_directory||[])for(const s of r.stages)for(const g of s.groups)if(g.id===groupId&&!g.cards.includes(cardId)){g.cards.push(cardId);return}}
  window.ENWAN_DIRECTORY={directory,ids,locations,add};
})();
