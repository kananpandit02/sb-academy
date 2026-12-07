import test from 'node:test';
import assert from 'node:assert/strict';
import {detectMaterialFormat,matchesMaterialHeader,materialFormats,isMaterialFormat} from '../apps/web/lib/learning/material-formats.ts';
test('allowlisted formats enforce MIME and byte limits',()=>{
 for(const [kind,rule] of Object.entries(materialFormats)){
 assert.equal(detectMaterialFormat('lecture.'+kind,rule.mime,rule.maxBytes),kind);
 assert.equal(detectMaterialFormat('lecture.'+kind,rule.mime,rule.maxBytes+1),null);
 assert.equal(detectMaterialFormat('lecture.'+kind,'text/html',100),null);
 }
 assert.equal(detectMaterialFormat('photo.JPEG','image/jpeg',100),'jpg');
 assert.equal(isMaterialFormat('__proto__'),false);
 assert.equal(detectMaterialFormat('file.svg','image/svg+xml',100),null);
});
test('preliminary file signature checks reject mismatched headers',()=>{
 const enc=new TextEncoder();
 assert.equal(matchesMaterialHeader('pdf',enc.encode('%PDF-1.7')),true);
 assert.equal(matchesMaterialHeader('pdf',enc.encode('<html>')),false);
 assert.equal(matchesMaterialHeader('docx',Uint8Array.from([80,75,3,4])),true);
 assert.equal(matchesMaterialHeader('pptx',Uint8Array.from([80,75,5,6])),false);
 assert.equal(matchesMaterialHeader('png',Uint8Array.from([137,80,78,71,13,10,26,10])),true);
 assert.equal(matchesMaterialHeader('jpg',Uint8Array.from([255,216,255])),true);
 assert.equal(matchesMaterialHeader('webp',enc.encode('RIFF0000WEBP')),true);
});
