import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertDataScope } from '../scripts/data-scope.mjs';
test('inclusive boundary and nested old sources',()=>{
  assert.doesNotThrow(()=>assertDataScope({date:'2022-01-01',text:'Founded in 1954',valid_from:'1999-01-01'}));
  assert.throws(()=>assertDataScope({published_at:'2026-12-10',source:{date:'2021-12-31'}}));
});
test('recent publication cannot authorize an old fiscal period',()=>{
  assert.throws(()=>assertDataScope({period_id:'FY2021-Q4',published_at:'2022-03-01'}));
  assert.doesNotThrow(()=>assertDataScope({period_id:'FY2021-Q4',period_end:'2022-06-30'}));
});
