import test from 'node:test';
import assert from 'node:assert/strict';
import {weightedExamPercentage as weighted,competitionRanks as rank} from '../apps/web/lib/learning/exam-metrics.ts';
test('weighted rather than mean percentage',()=>assert.equal(weighted([{score:10,maximum:10},{score:45,maximum:90}]),55));
test('negative scores retained',()=>assert.equal(weighted([{score:-2,maximum:10}]),-20));
test('empty and invalid metrics unavailable',()=>{assert.equal(weighted([]),null);assert.equal(weighted([{score:1,maximum:0}]),null);assert.equal(weighted([{score:11,maximum:10}]),null);});
test('shared competition ranks',()=>assert.deepEqual(rank([4,8,8,6]),[4,1,1,3]));
test('invalid rank input',()=>assert.throws(()=>rank([Infinity])));
