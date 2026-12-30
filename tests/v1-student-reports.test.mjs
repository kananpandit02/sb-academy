import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {activeWithin,performanceOf,presence} from '../apps/web/lib/v1/student-reports.ts';
import {workbook} from '../apps/web/lib/v1/student-workbook.ts';

const now=Date.parse('2026-12-30T11:00:00Z');
const ago=ms=>new Date(now-ms).toISOString();

test('online is recent foreground presence, distinct from general activity',()=>{
  assert.equal(presence({lastLogin:ago(100)},now),'Unknown');
  assert.equal(presence({lastSeen:ago(180000)},now),'Online');
  assert.equal(presence({lastSeen:ago(180001)},now),'Offline');
  assert.equal(presence({lastSeen:ago(1),blocked:true},now),'Blocked');
  assert.equal(presence({lastSeen:ago(1),status:'suspended'},now),'Restricted');
  assert.equal(activeWithin({},30,now),false);
  for(const d of [1,7,30]) {
    assert.equal(activeWithin({lastActive:ago(d*86400000)},d,now),true);
    assert.equal(activeWithin({lastActive:ago(d*86400000+1)},d,now),false);
  }
});

test('topic rates are weighted, chronological and ignore unfinished tests',()=>{
  const result=performanceOf({attempts:[
    {id:'b',finished:ago(500),correct:1,skipped:1,wrong:0,status:'submitted'},
    {id:'c',status:'expired'},
    {id:'a',finished:ago(5000),correct:0,skipped:0,wrong:3,status:'submitted'}
  ],topics:[
    {attempt:'a',topic:'Math',correct:0,total:3},
    {attempt:'b',topic:'Math',correct:1,total:1},
    {attempt:'c',topic:'Math',correct:1,total:1},
    {attempt:'b',topic:'Science',correct:0,total:1}
  ]});
  assert.deepEqual(result.trend.map(x=>x.accuracy),[0,50]);
  assert.deepEqual(result.subjects.map(x=>[x.name,x.accuracy,x.change]),[['Science',0,null],['Math',25,100]]);
  assert.deepEqual(performanceOf({attempts:[],topics:[]}),{subjects:[],trend:[]});
});

test('Excel export round-trips Bengali, literal formulas, UTR and numeric scores',async()=>{
  const read=createRequire(new URL('../apps/web/package.json',import.meta.url))('read-excel-file/node');
  const rows=[['Student','UTR','Note','Score'],['সৌরভ & রিয়া','000012345678','=1+1',-1.5]];
  const bytes=await workbook([{title:'Students',rows},{title:'Scores',rows:[['Exam'],['Physics']]}]);
  assert.deepEqual(await read(Buffer.from(bytes)),rows);
  assert.deepEqual(await read(Buffer.from(bytes),{sheet:'Scores'}),[['Exam'],['Physics']]);
});
