import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('shared action button owns the loading spinner',async()=>{
 const css=await readFile(new URL('../apps/web/app/globals.css',import.meta.url),'utf8');
 const button=await readFile(new URL('../apps/web/components/action-button.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(css,/\.button\[aria-busy[^\]]*\]::(?:before|after)/);
 assert.match(button,/sb-action-spin/);
 assert.equal((button.match(/<svg\b/g)||[]).length,1);
 assert.match(button,/prefers-reduced-motion/);
});
