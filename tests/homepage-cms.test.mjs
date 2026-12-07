import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../apps/web/lib/cms/homepage-content.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {parseHomepageContent,safeContentLink,visibleHomepageSections,sectionKinds}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const section={id:'hero',kind:'hero',enabled:true,order:10,title:' Mathematics ',description:' গণিত '};
const wrap=(...sections)=>({schemaVersion:1,sections});
test('all supported kinds and multilingual text normalize safely',()=>{
 const parsed=parseHomepageContent(wrap(...sectionKinds.map((kind,i)=>({...section,id:'s-'+i,kind}))));
 assert.equal(parsed.sections.length,sectionKinds.length);
 assert.equal(parsed.sections[0].title,'Mathematics');
 assert.equal(parsed.sections[0].description,'গণিত');
});
test('reject malformed content and duplicate identifiers',()=>{
 for(const change of [{id:'<bad>'},{kind:'unknown'},{enabled:'yes'},{order:-1},{order:1.2},{title:' '},{description:'x'.repeat(4001)},{ctaLabel:'Learn'},{ctaHref:'/courses'},{startsAt:'invalid'},{startsAt:'2027-01-02T00:00:00Z',endsAt:'2027-01-01T00:00:00Z'}])assert.equal(parseHomepageContent(wrap({...section,...change})),null);
 assert.equal(parseHomepageContent(wrap(section,section)),null);
 assert.equal(parseHomepageContent({schemaVersion:2,sections:[]}),null);
});
test('reject unsafe link schemes and protocol-relative paths',()=>{
 for(const link of ['javascript:alert(1)','data:text/html,x','//evil.example','/\\evil.example','/%2fevil.example','http://example.com','https://user:pass@example.com'])assert.equal(safeContentLink(link),false,link);
 for(const link of ['#paths','/en/courses','https://example.com/'])assert.equal(safeContentLink(link),true,link);
});
test('visibility is deterministic with inclusive start and exclusive end',()=>{
 const content=parseHomepageContent(wrap(section,{...section,id:'a',order:1,startsAt:'2027-01-01T00:00:00Z'},{...section,id:'b',order:1},{...section,id:'expired',endsAt:'2027-01-01T00:00:00Z'},{...section,id:'disabled',enabled:false},{...section,id:'future',startsAt:'2027-02-01T00:00:00Z'}));
 assert.deepEqual(visibleHomepageSections(content,new Date('2027-01-01T00:00:00Z')).map(s=>s.id),['a','b','hero']);
 assert.deepEqual(visibleHomepageSections(content,new Date('invalid')),[]);
});

test('optional SEO metadata is preserved and validated',()=>{
 const seo={title:' Mathematics academy ',description:' Learn mathematics '};
 assert.deepEqual(parseHomepageContent({...wrap(section),seo}).seo,{title:'Mathematics academy',description:'Learn mathematics'});
 for(const invalid of [null,{}, {title:'',description:'Valid'},{title:'x'.repeat(121),description:'Valid'},{title:'Valid',description:'x'.repeat(321)}])assert.equal(parseHomepageContent({...wrap(section),seo:invalid}),null);
});
