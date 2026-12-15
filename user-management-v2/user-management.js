/* ENWAN user management V2 — only UI, no auth or database changes.
 * Host must supply the authenticated production adapter described in README.md.
 */
export const LEVELS=Object.freeze([
 {id:'manager1',label:'一级管理者',desc:'查看全部业务及金额，管理、编辑和审批业务。'},
 {id:'manager2',label:'二级管理者',desc:'管理、编辑和审批业务，不得查看敏感金额。'},
 {id:'editor',label:'可编辑使用者',desc:'录入和修改授权范围内的业务，不得管理他人或查看敏感金额。'},
 {id:'reader',label:'只读使用者',desc:'仅查看授权范围内的非金额信息，不可操作。'},
 {id:'finance',label:'财务使用者',desc:'查看授权系统的全部金额及相关记录；仅执行财务业务，不干涉生产。'},
 {id:'hidden',label:'不可见',desc:'没有模块访问权；直接访问页面、接口也应拒绝。'}
]);
const levelMap=new Map(LEVELS.map(x=>[x.id,x]));
const css=String.raw`
.ewum{--blue:#1769d2;--line:#e2e5eb;--muted:#647081;--bg:#f4f5f7;--ink:#18212e;box-sizing:border-box;font:16px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--ink);background:var(--bg);width:100%;max-width:100%;min-width:0;min-height:100dvh;padding:12px max(12px,env(safe-area-inset-right)) calc(20px + env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
.ewum *, .ewum *::before,.ewum *::after{box-sizing:border-box}
.ewum button,.ewum input,.ewum select{font:inherit;color:inherit;min-width:0;max-width:100%;border:1px solid var(--line);border-radius:9px;background:#fff;padding:8px 12px;min-height:44px}
.ewum button{cursor:pointer}.ewum button:disabled,.ewum input:disabled,.ewum select:disabled{opacity:.5;cursor:default}
.ewum button:focus-visible,.ewum input:focus-visible,.ewum select:focus-visible,.ewum summary:focus-visible{outline:3px solid #9bc6ff;outline-offset:2px}
.ewum .wrap{max-width:880px;margin:0 auto;min-width:0}
.ewum h1,.ewum h2,.ewum h3,.ewum p{margin:0;overflow-wrap:anywhere}.ewum h1{font-size:23px;line-height:1.3}.ewum h2{font-size:18px}.ewum h3{font-size:15px}.ewum small{color:var(--muted);font-size:13px;overflow-wrap:anywhere}
.ewum .bar,.ewum .line,.ewum .tools{display:flex;gap:8px;align-items:center;min-width:0}.ewum .bar,.ewum .tools{flex-wrap:wrap}.ewum .bar{margin-bottom:14px}.ewum .grow{flex:1;min-width:0}.ewum .primary{background:var(--blue);color:white;border-color:var(--blue);font-weight:600}.ewum .link{color:var(--blue);background:transparent;border-color:transparent}.ewum .danger{color:#b42318}.ewum .muted{color:var(--muted)}
.ewum .panel{background:white;border:1px solid var(--line);border-radius:13px;padding:12px;margin:10px 0;min-width:0}.ewum .search{width:100%;margin:8px 0}.ewum .filters{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.ewum label{display:block;color:var(--muted);font-size:13px}.ewum label input,.ewum label select{display:block;width:100%;margin:4px 0 8px;color:var(--ink);font-size:16px}
.ewum details{min-width:0}.ewum summary{cursor:pointer;list-style:none;min-height:44px;display:flex;align-items:center;gap:8px;font-weight:600;overflow-wrap:anywhere}.ewum summary::-webkit-details-marker{display:none}.ewum summary::before{content:"›";font-size:23px;color:var(--muted)}.ewum details[open]>summary::before{transform:rotate(90deg)}.ewum .person{width:100%;display:flex;align-items:center;text-align:left;gap:10px;border:0;border-top:1px solid var(--line);border-radius:0;padding:10px 2px;background:white;min-height:64px}.ewum .person-name{display:block;font-weight:650;font-size:16px;overflow-wrap:anywhere}.ewum .person-meta{display:block;font-size:13px;color:var(--muted);overflow-wrap:anywhere}.ewum .status{white-space:nowrap;font-size:12px;color:#15743e}.ewum .status.off{color:var(--muted)}.ewum .chevron{color:var(--muted);font-size:22px;flex:none}.ewum .row-end{display:flex;align-items:flex-end;flex-direction:column;gap:4px;max-width:45%;min-width:0;text-align:right}
.ewum .badge{display:inline-block;font-size:12px;color:#344054;background:#edf1f6;border-radius:6px;padding:2px 6px;overflow-wrap:anywhere}.ewum .permission{padding:10px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) minmax(130px,46%);align-items:center;gap:8px}.ewum .permission select,.ewum .levelpick{width:100%;padding:8px 5px;font-size:14px}.ewum .levelpick{display:flex;justify-content:space-between;align-items:center;gap:4px;text-align:left;color:var(--blue)}.ewum .choices{grid-column:1/-1;display:grid;gap:6px;padding:4px 0 6px}.ewum .choices button{text-align:left;padding:9px 10px}.ewum .choices button[aria-pressed=true]{border-color:var(--blue);background:#eaf3ff}.ewum .choices small{margin-top:3px}.ewum .choices .titleline{display:flex;gap:8px;justify-content:space-between;align-items:center}.ewum .permission strong{font-size:15px;overflow-wrap:anywhere}.ewum .permission small{display:block}.ewum .alert{border-left:3px solid #b45309;padding:10px;background:#fff7e8;color:#783d13;margin:10px 0;overflow-wrap:anywhere}.ewum .notice{padding:8px;color:var(--muted)}.ewum .actions{position:sticky;bottom:0;background:var(--bg);padding:10px 0 calc(8px + env(safe-area-inset-bottom));display:flex;gap:8px;align-items:center;z-index:2}.ewum .actions button{flex:1}.ewum .rolehelp{padding:10px 0;border-top:1px solid var(--line)}.ewum .rolehelp p{font-size:14px;color:var(--muted)}.ewum .count{font-size:13px;color:var(--muted);font-weight:400}.ewum .spacer{height:6px}
@media(min-width:700px){.ewum{padding:24px}.ewum .panel{padding:16px}.ewum .permission{grid-template-columns:minmax(0,1fr) 200px}}
@media(max-width:350px){.ewum .permission{grid-template-columns:minmax(0,1fr)}.ewum .row-end{max-width:42%}.ewum h1{font-size:20px}}
`;
function node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=String(txt);return el}
function add(el,...children){el.append(...children.filter(Boolean));return el}
function btn(text,fn,cls=''){const b=node('button',cls,text);b.type='button';b.addEventListener('click',fn);return b}
function opt(value,label){const o=node('option','',label);o.value=value;return o}
function choice(items,value,onchange,label){const s=node('select');s.setAttribute('aria-label',label);for(const [v,l] of items)s.append(opt(v,l));s.value=value;s.addEventListener('change',()=>onchange(s.value));return s}
function group(items,key){const m=new Map();for(const x of items){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return [...m].sort((a,b)=>a[0].localeCompare(b[0],'zh-CN'))}
const str=x=>typeof x==='string'?x:'';
const dept=x=>str(x.department)||'未分部门';
const validLevel=id=>levelMap.has(id);
function labelOf(id){return levelMap.get(id)?.label||'原有自定义权限'}
function assertUsers(r){if(!r||!Array.isArray(r.users))throw Error('用户列表返回格式异常');const ids=new Set();for(const u of r.users){if(!u||typeof u.id!=='string'||!u.id||ids.has(u.id)||typeof u.name!=='string'||typeof u.active!=='boolean')throw Error('账户数据不完整或重复');ids.add(u.id)}return r.users}
function assertDetail(r,id){if(!r||!r.person||r.person.id!==id||typeof r.person.name!=='string'||typeof r.person.active!=='boolean'||typeof r.revision!=='string'||!r.revision||!Array.isArray(r.modules))throw Error('账户详情或版本号异常');const seen=new Set();for(const m of r.modules){if(!m||typeof m.id!=='string'||!m.id||seen.has(m.id)||!Array.isArray(m.choices)||m.choices.some(x=>!validLevel(x))||!(m.level===null||validLevel(m.level)))throw Error('权限数据不完整，禁止保存');seen.add(m.id)}return r}
function helpPanel(){const d=node('details','panel');add(d,node('summary','','权限说明 · 六种标准权限'));for(const level of LEVELS)add(d,add(node('div','rolehelp'),node('strong','',level.label),node('p','',level.desc)));add(d,node('p','notice','六种类型不是逐级继承；各模块按实际支持能力选择。甲方、外包及原有自定义授权保留原规则。'));return d}
export function buildPatch(detail,draft){const changes=[];for(const m of detail.modules){if(!draft.levels.has(m.id))continue;const next=draft.levels.get(m.id);if(next===m.level)continue;if(!m.choices.includes(next)||!validLevel(next))throw Error('模块不支持所选权限');changes.push({moduleId:m.id,level:next})}const profile={};for(const k of ['department','position']){if(!Object.hasOwn(draft.profile,k))continue;const next=draft.profile[k];if(next===str(detail.person[k]))continue;const choices=detail.profileChoices?.[k];if(!Array.isArray(choices)||!choices.includes(next))throw Error('无权修改该字段');profile[k]=next}return {revision:detail.revision,permissions:changes,profile,...(draft.active!==detail.person.active?{active:draft.active}:{})}}
export function mountUserManagement(root,adapter){
 if(!(root instanceof Element)||!adapter||typeof adapter.listUsers!=='function'||typeof adapter.getUser!=='function'||typeof adapter.saveUser!=='function')throw Error('缺少正式用户管理适配器，禁止启动');
 if(!document.getElementById('ewum-v2-css')){const style=node('style');style.id='ewum-v2-css';style.textContent=css;document.head.append(style)}
 root.classList.add('ewum');const wrap=node('main','wrap');root.replaceChildren(wrap);
 let users=[],query='',department='',status='all',detail=null,draft=null,busy=false,error='',message='',view='list',epoch=0,disposed=false;
 let expanded=new Set(),moduleQuery='',moduleOpen=new Set(),pickerId=null,searchEl=null;
 const canLeave=()=>!dirty()||window.confirm('尚有未保存的修改，确定放弃？');
 const dirty=()=>{if(!detail||!draft)return false;try{const p=buildPatch(detail,draft);return !!(p.permissions.length||Object.keys(p.profile).length||Object.hasOwn(p,'active'))}catch{return true}};
 const onUnload=e=>{if(dirty()){e.preventDefault();e.returnValue=''}};
 window.addEventListener('beforeunload',onUnload);
 function header(title,back){const bar=node('header','bar');if(back)add(bar,btn('‹ 返回',back,'link'));add(bar,node('h1','grow',title));return bar}
 function alertArea(){if(error){const n=node('div','alert',error);n.setAttribute('role','alert');add(wrap,n)}if(message){const n=node('div','notice',message);n.setAttribute('role','status');add(wrap,n)}}
 function lock(){for(const c of wrap.querySelectorAll('button,input,select'))c.disabled=true}
 function render(){if(disposed)return;wrap.replaceChildren();if(view==='list')renderList();else if(view==='detail')renderDetail();else {add(wrap,header('用户管理',()=>{epoch++;busy=false;view='list';error='';render()}),node('p','notice','正在读取账户详情…'));}if(busy)lock()}
 function renderList(){
  const bar=header('用户管理',typeof adapter.goBack==='function'?()=>adapter.goBack():null);
  if(typeof adapter.openCreate==='function')add(bar,btn('＋ 新增',()=>runFlow('openCreate'),'primary'));
  add(wrap,bar,helpPanel());alertArea();
  const panel=node('section','panel');const top=node('div','line');add(top,node('h2','grow','人员列表'),node('small','',users.length+' 人'),btn('刷新',()=>load(),'link'));add(panel,top);
  searchEl=node('input','search');searchEl.type='search';searchEl.placeholder='搜索姓名、部门、职位';searchEl.value=query;searchEl.setAttribute('aria-label','搜索人员');
  const results=node('div');searchEl.addEventListener('input',()=>{query=searchEl.value;drawList(results)});add(panel,searchEl);
  const filters=node('div','filters');const departments=[...new Set(users.map(dept))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
  add(filters,choice([['','全部部门'],...departments.map(d=>[d,d])],department,v=>{department=v;drawList(results)},'部门筛选'),choice([['all','全部状态'],['active','已启用'],['off','已停用']],status,v=>{status=v;drawList(results)},'状态筛选'));
  add(panel,filters,results);add(wrap,panel);drawList(results)
 }
 function drawList(target){
  target.replaceChildren();const q=query.trim().toLocaleLowerCase();const filtered=users.filter(u=>(!department||dept(u)===department)&&(status==='all'||(status==='active')===u.active)&&(!q||[u.name,u.department,u.position,u.identityLabel].some(x=>str(x).toLocaleLowerCase().includes(q))));
  if(!filtered.length){add(target,node('p','notice',error?'账户列表读取失败，请刷新重试。':busy?'正在加载账户…':users.length?'没有符合条件的账户。':'暂无账户。'));return}
  for(const [name,people] of group(filtered,dept)){const d=node('details','panel');d.open=!!q||expanded.has(name);d.addEventListener('toggle',()=>{if(!d.isConnected)return;d.open?expanded.add(name):expanded.delete(name)});add(d,add(node('summary'),node('span','grow',name),node('span','count',people.length+' 人')));
   for(const u of people.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'))){const b=btn('',()=>openUser(u.id),'person');const info=add(node('div','grow'),node('span','person-name',u.name),node('span','person-meta',[u.position,u.identityLabel].filter(Boolean).join(' · ')||'—'));const end=add(node('div','row-end'),node('span','status'+(u.active?'':' off'),u.active?'已启用':'已停用'));if(u.moneyLabel)add(end,node('span','badge',u.moneyLabel));add(b,info,end,node('span','chevron','›'));add(d,b)}add(target,d)
  }
 }
 async function load(){const ticket=++epoch;busy=true;error='';view='list';render();try{const list=assertUsers(await adapter.listUsers());if(ticket!==epoch||disposed)return;users=list;if(!expanded.size&&users.length)for(const d of new Set(users.map(dept)))expanded.add(d);if(department&&!users.some(u=>dept(u)===department))department=''}catch(e){if(ticket===epoch)error='无法读取已有账户：'+(e?.message||'请重试')}finally{if(ticket===epoch){busy=false;render()}}}
 function initDraft(){draft={levels:new Map(),profile:{},active:detail.person.active};moduleQuery='';moduleOpen=new Set();pickerId=null}
 async function openUser(id){const ticket=++epoch;view='loading';busy=true;error='';message='';render();try{const data=assertDetail(await adapter.getUser(id),id);if(ticket!==epoch||disposed)return;detail=data;initDraft();view='detail'}catch(e){if(ticket===epoch){view='list';error='无法读取账户：'+(e?.message||'请重试')}}finally{if(ticket===epoch){busy=false;render()}}}
 function back(){if(busy||!canLeave())return;detail=null;draft=null;message='';load()}
 function renderDetail(){
  const p=detail.person;add(wrap,header('账户设置',back),helpPanel());alertArea();
  const basic=node('section','panel');add(basic,add(node('div','line'),node('h2','grow',p.name),node('span','status'+(p.active?'':' off'),p.active?'已启用':'已停用')),node('small','',p.identityLabel||'原有账户身份'));
  for(const [k,label] of [['department','部门'],['position','职位']]){const field=node('label','',label);const value=Object.hasOwn(draft.profile,k)?draft.profile[k]:str(p[k]);const available=detail.profileChoices?.[k];if(Array.isArray(available)&&available.length){const items=[...new Set([str(p[k]),...available])].map(v=>[v,v||'未设置']);add(field,choice(items,value,v=>{draft.profile[k]=v;updateSave()},label))}else add(field,node('p','',value||'未设置'));add(basic,field)}
  add(wrap,basic);
  const perms=node('section','panel');add(perms,node('h2','','各系统权限'),node('p','notice','只修改选中的系统；未修改的历史权限保持原样。'));
  const s=node('input','search');s.type='search';s.placeholder='搜索系统名称';s.value=moduleQuery;s.setAttribute('aria-label','搜索系统');const results=node('div');s.addEventListener('input',()=>{moduleQuery=s.value;drawModules(results)});add(perms,s,results);drawModules(results);add(wrap,perms);
  const account=node('section','panel');add(account,node('h2','','账户安全'));
  if(typeof adapter.openPasswordReset==='function'&&detail.canResetPassword===true)add(account,btn('重置密码',()=>runFlow('openPasswordReset',p.id),'link'));
  if(detail.canChangeActive===true){const toggle=btn(draft.active?'停用账户':'启用账户',()=>{const next=!draft.active;if(!window.confirm(next?'确认启用该账户？':'确认停用该账户？历史数据不会删除。'))return;draft.active=next;render()},draft.active?'danger':'link');add(account,toggle);if(draft.active!==p.active)add(account,node('p','notice','账户状态修改待保存。'))}
  add(wrap,account);const action=node('div','actions');add(action,btn('取消',back),btn('保存修改',save,'primary'));action.lastChild.dataset.ewSave='1';add(wrap,action);updateSave()
 }
 function drawModules(target){target.replaceChildren();const q=moduleQuery.trim().toLocaleLowerCase();const modules=detail.modules.filter(m=>!q||[m.name,m.group].some(v=>str(v).toLocaleLowerCase().includes(q)));
  if(!modules.length){add(target,node('p','notice','没有匹配的系统'));return}
  for(const [name,ms] of group(modules,m=>str(m.group)||'其他系统')){const d=node('details');d.open=!!q||moduleOpen.has(name);d.addEventListener('toggle',()=>{if(!d.isConnected)return;d.open?moduleOpen.add(name):moduleOpen.delete(name)});add(d,add(node('summary'),node('span','grow',name),node('span','count',ms.length+' 项')));
   for(const m of ms){const current=draft.levels.has(m.id)?draft.levels.get(m.id):m.level;const row=node('div','permission');const title=add(node('div'),node('strong','',m.name||m.id),node('small','',m.level===null?'原有自定义权限 · 不修改即保留':m.note||''));let control;
    if(m.choices.length===0){control=node('span','badge',labelOf(current))}else{
     const options=m.choices.map(x=>[x,labelOf(x),levelMap.get(x).desc]);
     if(m.level===null)options.unshift([null,'保留原有权限','当前为自定义授权，不自动转换。']);else if(!m.choices.includes(m.level))options.unshift([m.level,labelOf(m.level)+'（保持）','保留现有授权。']);
     control=btn('',()=>{pickerId=pickerId===m.id?null:m.id;moduleOpen.add(name);drawModules(target)},'levelpick');control.setAttribute('aria-expanded',String(pickerId===m.id));control.setAttribute('aria-label',(m.name||m.id)+'：'+labelOf(current));add(control,node('span','',labelOf(current)),node('span','',pickerId===m.id?'⌃':'⌄'));
     if(pickerId===m.id){const choices=node('div','choices');for(const [value,label,desc] of options){const pick=btn('',()=>{if(value===m.level)draft.levels.delete(m.id);else draft.levels.set(m.id,value);pickerId=null;moduleOpen.add(name);drawModules(target);updateSave()});pick.setAttribute('aria-pressed',String(value===current));add(pick,add(node('div','titleline'),node('strong','',label),value===current?node('small','','当前选中'):null),node('small','',desc));add(choices,pick)}add(row,title,control,choices);add(d,row);continue}
    }
    add(row,title,control);add(d,row)
   }add(target,d)
  }
 }
 function updateSave(){const b=wrap.querySelector('[data-ew-save]');if(b)b.disabled=busy||!dirty()}
 async function save(){if(busy||!dirty())return;let patch;try{patch=buildPatch(detail,draft)}catch(e){error=e.message;render();return}
  const summary=patch.permissions.map(x=>(detail.modules.find(m=>m.id===x.moduleId)?.name||x.moduleId)+' → '+labelOf(x.level));if(Object.keys(patch.profile).length)summary.push('基础资料');if(Object.hasOwn(patch,'active'))summary.push(patch.active?'启用账户':'停用账户');if(!window.confirm('确认保存以下修改？\n'+summary.join('\n')))return;
  const id=detail.person.id;busy=true;error='';message='';render();
  try{await adapter.saveUser(id,patch)}catch(e){busy=false;error='保存失败，未确认生效：'+(e?.message||'请重试');render();return}
  detail=null;draft=null;busy=false;message='修改已保存，正在刷新人员列表。';await load()
 }
 async function runFlow(method,id){if(busy||!canLeave())return;busy=true;error='';render();try{await adapter[method](id);detail=null;draft=null;busy=false;await load()}catch(e){busy=false;error='操作未完成：'+(e?.message||'请重试');render()}}
 load();return ()=>{disposed=true;epoch++;window.removeEventListener('beforeunload',onUnload);root.replaceChildren();root.classList.remove('ewum')}
}
