import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS,buildPatch,compareDepartments,moduleGroup} from './user-management.js';
const detail={person:{id:'demo',active:true,department:'摄影部',position:'摄影师'},revision:'v1',modules:[{id:'a',level:'reader',choices:['reader','editor']},{id:'b',level:null,choices:['reader','hidden']},{id:'c',level:'manager1',choices:[]}],profileChoices:{department:['摄影部','后期部'],position:['摄影师']}};
const draft=(levels=[],profile={},active=true)=>({levels:new Map(levels),profile,active});
test('six distinct standard types',()=>assert.equal(new Set(LEVELS.map(x=>x.id)).size,6));
test('empty change retains every existing permission including legacy',()=>assert.deepEqual(buildPatch(detail,draft()),{revision:'v1',permissions:[],profile:{}}));
test('only explicitly changed module',()=>assert.deepEqual(buildPatch(detail,draft([['a','editor']])),{revision:'v1',permissions:[{moduleId:'a',level:'editor'}],profile:{}}));
test('same level does not trigger write',()=>assert.deepEqual(buildPatch(detail,draft([['a','reader']])).permissions,[]));
test('unsupported elevation refused',()=>assert.throws(()=>buildPatch(detail,draft([['a','manager1']]))));
test('locked module remains locked',()=>assert.throws(()=>buildPatch(detail,draft([['c','hidden']]))));
test('legacy only converted by explicit supported choice',()=>assert.deepEqual(buildPatch(detail,draft([['b','hidden']])).permissions,[{moduleId:'b',level:'hidden'}]));
test('profile and status changes do not rewrite permissions',()=>assert.deepEqual(buildPatch(detail,draft([], {department:'后期部'},false)),{revision:'v1',permissions:[],profile:{department:'后期部'},active:false}));
test('unauthorized profile rejected',()=>assert.throws(()=>buildPatch(detail,draft([],{position:'总经理'}))));

test('management first and unknown department retained',()=>assert.deepEqual(['财务部','摄影部','管理层','新部门','活动部'].sort(compareDepartments),['管理层','活动部','摄影部','财务部','新部门']));
test('explicit unintegrated status grouped separately',()=>assert.equal(moduleGroup({status:'unintegrated',group:'生产业务',choices:[]}), '未接入统一鉴权'));
test('legacy server note identifies unavailable module',()=>assert.equal(moduleGroup({note:'未接入统一鉴权',group:'工具',choices:[]}), '未接入统一鉴权'));
test('locked security module retains category',()=>assert.equal(moduleGroup({status:'locked',note:'独立授权',group:'安全敏感',choices:[]}), '安全敏感'));
