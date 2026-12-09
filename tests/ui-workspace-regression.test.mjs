import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('apps/web/app/[locale]/account/workspace-shell.tsx');
const compiled=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
const mod={exports:{}};
new Function('require','module','exports',compiled)(require,mod,mod.exports);
const Shell=mod.exports.default;
const roles={student:['student-enrollments','student-announcements'],educator:['teacher-courses','teacher-classes'],admin:['operations-catalog','admin-activity'],super_admin:['operations-memberships','executive-activity'],developer:['operations-diagnostics','developer-capabilities']};
const render=(role,locale,showAcademic,studentDetail=false)=>renderToStaticMarkup(React.createElement(Shell,{role,locale,showAcademic,studentDetail,children:null,security:null,switcher:null}));
for(const locale of ['en','bn','hi'])for(const [role,anchors] of Object.entries(roles)){
 test(locale+' '+role+' admitted mobile navigation',()=>{
  const html=render(role,locale,true);
  const nav=html.match(/<nav class="student-mobile-nav"[^>]*>(.*?)<\/nav>/s)?.[1];
  assert.ok(nav);assert.equal((nav.match(/<a /g)||[]).length,4);
  for(const id of ['workspace-overview',...anchors,'account-profile'])assert.ok(nav.includes('href="#'+id+'"'));
  assert.match(html,/<main id="main" tabindex="-1"/);
 });
 test(locale+' '+role+' unadmitted navigation is hidden',()=>{
  const html=render(role,locale,false);
  assert.ok(!html.includes('class="student-mobile-nav"'));
  for(const id of anchors)assert.ok(!html.includes('href="#'+id+'"'));
 });
}
test('course detail shortcuts return to dashboard except local profile',()=>{
 const html=render('student','en',true,true);
 const nav=html.match(/<nav class="student-mobile-nav"[^>]*>(.*?)<\/nav>/s)?.[1];
 assert.ok(nav.includes('href="/en/account#student-enrollments"'));
 assert.ok(nav.includes('href="#account-profile"'));
});
test('theme bootstrap accepts only allowed values and survives unavailable storage',()=>{
 const script=read('apps/web/app/[locale]/layout.tsx').match(/__html:"([^"]+)"/)?.[1];
 assert.ok(script);
 for(const [value,expected] of [['light','light'],['dark','dark'],['system','system'],['invalid','system'],[null,'system']]){
  const document={documentElement:{dataset:{}}};
  new Function('localStorage','document',script)({getItem:()=>value},document);
  assert.equal(document.documentElement.dataset.theme,expected);
 }
 assert.doesNotThrow(()=>new Function('localStorage','document',script)({getItem(){throw Error('blocked')}},{documentElement:{dataset:{}}}));
});
