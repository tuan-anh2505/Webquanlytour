import { test } from 'node:test';
import assert from 'node:assert/strict';
import { money } from '../src/services/format.js';
test('số tiền báo cáo lớn vẫn giữ phần lẻ và khoản hoàn ròng âm',() => {
  assert.equal(money('999999999999899.98'),'999.999.999.999.899,98\u00a0₫');
  assert.equal(money('-0.01'),'-0,01\u00a0₫');
  assert.equal(money('-100.10'),'-100,1\u00a0₫');
});
