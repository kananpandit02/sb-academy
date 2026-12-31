import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeHome,canStart,appDownload,formatTime,accuracy,validAnswers} from '../apps/web/lib/v1/student.ts';

test('student catalog restricts locked papers and unrelated demos',()=>{
 const home=normalizeHome({tests:null});
 assert.deepEqual(home.tests,[]);
 const series={id:'a',access_type:'paid'};
 const paper={series_id:'a',is_free_demo:false};
 assert.equal(canStart(home,series,paper),false);
 assert.equal(canStart(home,series,{...paper,is_free_demo:true}),true);
 assert.equal(canStart(home,series,{series_id:'b',is_free_demo:true}),false);
 assert.equal(canStart(home,{...series,access_type:'free'},paper),true);
 assert.equal(canStart({...home,access:['a']},series,paper),true);
});
test('exam input, clock and score',()=>{
 const id='12345678-abcd-4abc-8abc-123456789012';
 assert.ok(validAnswers({[id]:0}));
 for(const v of [[],null,{bad:1},{[id]:6},{[id]:-1},{[id]:'0'}])assert.equal(validAnswers(v),false);
 assert.equal(formatTime(-1),'00:00');
 assert.equal(formatTime(125),'02:05');
 assert.equal(accuracy({correct_count:3,wrong_count:1,skipped_count:1}),60);
});
test('download links stay on official GitHub releases',()=>{
 const url='https://github.com/kananpandit02/sb-academy/releases/download/v1.0.0/SB-Academy.apk';
 assert.equal(appDownload(url),url);
 assert.equal(appDownload(url.replace('github.com','github.com.example.org')),null);
 assert.equal(appDownload(url.replace('sb-academy','other')),null);
 assert.equal(appDownload(null),null);
});
