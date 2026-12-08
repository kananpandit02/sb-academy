import test from 'node:test';
import assert from 'node:assert/strict';
import {detectExamFile,MAX_EXAM_FILE} from '../apps/web/lib/learning/exam-file-validation.ts';
test('rejects oversized and tiny bytes',()=>{assert.equal(detectExamFile(new Uint8Array(MAX_EXAM_FILE+1)),null);assert.equal(detectExamFile(new Uint8Array(11)),null);});
test('rejects fake extension content',()=>assert.equal(detectExamFile(new TextEncoder().encode('<html>not a document</html>')),null));
test('rejects truncated PDF',()=>assert.equal(detectExamFile(new TextEncoder().encode('%PDF-1.7\ntruncated')),null));
test('PDF signature and EOF accepted as preliminary check',()=>assert.equal(detectExamFile(new TextEncoder().encode('%PDF-1.7\n%%EOF\n'))?.format,'pdf'));
test('rejects oversized PNG dimensions',()=>{const b=new Uint8Array(33);b.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);const d=new DataView(b.buffer);d.setUint32(16,100000);d.setUint32(20,100000);assert.equal(detectExamFile(b),null);});
test('rejects missing JPEG terminator',()=>{const b=new Uint8Array(12);b.set([255,216,255]);assert.equal(detectExamFile(b),null);});
