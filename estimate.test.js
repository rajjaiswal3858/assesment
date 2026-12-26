import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimate } from './estimate.js';

const workbook = {
  users: 120, traffic: Array(24).fill(140), storage: 10, transfer: 4,
  osControl: false, campusData: true,
};

test('applies rate card, peak reservations, and monthly fees', () => {
  const report = estimate(workbook);
  assert.equal(report.costs[0].compute, 5760);
  assert.equal(report.costs[4].compute, 3456);
  assert.equal(report.costs[6].compute, 8640);
  assert.equal(report.costs[7].total, 18040);
  assert.equal(report.costs[8].total, 9706.67);
  assert.equal(report.recommendation.deployment, 'Hybrid');
  assert.equal(report.mixed.total, 3496);
});

test('holds scale-up for one hour and adds one PaaS instance at a time', () => {
  const report = estimate({ ...workbook, traffic: [0, ...Array(23).fill(440)] });
  const { rows, breaches } = report.simulations.PaaS;
  assert.deepEqual(rows.slice(0, 6).map(row => row.running), [1, 1, 2, 3, 4, 5]);
  assert.deepEqual(breaches, [1, 2]);
  assert.equal(rows[0].fixed, 5);
});

test('downscales immediately, including the hour after a one-hour spike', () => {
  const report = estimate({ ...workbook, traffic: [0, 440, ...Array(22).fill(0)] });
  assert.deepEqual(report.simulations.PaaS.rows.slice(0, 3).map(row => row.running), [1, 1, 1]);
});

test('rejects malformed traffic, negative usage, and missing constraints', () => {
  for (const change of [{ traffic: [] }, { storage: -1 }, { campusData: null }]) {
    assert.throws(() => estimate({ ...workbook, ...change }), RangeError);
  }
});