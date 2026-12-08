import test from 'node:test';import assert from 'node:assert/strict';import {validManualGrade as valid} from '../apps/web/lib/learning/manual-grade-validation.ts';
test('zero and fractional marks accepted',()=>{assert.equal(valid(0,5,''),true);assert.equal(valid(2.35,5,'Good'),true);});
test('reject out of bounds',()=>{assert.equal(valid(-1,5,''),false);assert.equal(valid(5.01,5,''),false);});
test('reject nonfinite and excessive precision',()=>{for(const x of [NaN,Infinity,1.001])assert.equal(valid(x,5,''),false);});
test('reject invalid maximum and nonnumeric inputs',()=>{assert.equal(valid(1,0,''),false);assert.equal(valid('1',5,''),false);});
test('bound feedback length',()=>{assert.equal(valid(1,5,'a'.repeat(2001)),false);});
