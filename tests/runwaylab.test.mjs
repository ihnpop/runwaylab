import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS,
  runSimulation,
  runMonteCarlo,
  applySurvivalLever,
  buildCashflowCsv,
  buildInvestorMemo,
} from '../js/sim-engine.js';

test('1. AI DevTool Seed preset starts Default Dead due to high LLM COGS and Month-5 hire', () => {
  const sim = runSimulation(PRESETS.ai_devtool);
  assert.equal(sim.defaultAlive, false);
  assert.ok(sim.zeroCashMonth !== null && sim.zeroCashMonth > 5 && sim.zeroCashMonth < 24);
  assert.match(sim.verdict, /DEFAULT DEAD/);
});

test('2. Student Indie SaaS preset reaches Default Alive within 24 months', () => {
  const sim = runSimulation(PRESETS.student_saas);
  assert.equal(sim.defaultAlive, true);
  assert.equal(sim.zeroCashMonth, null);
  assert.ok(sim.profitableMonth !== null && sim.profitableMonth <= 12);
});

test('3. Full Survival Playbook flips AI DevTool Seed from Default Dead to Default Alive', () => {
  const before = runSimulation(PRESETS.ai_devtool);
  const optimized = applySurvivalLever(PRESETS.ai_devtool, 'optimize_all');
  const after = runSimulation(optimized);
  assert.equal(before.defaultAlive, false);
  assert.equal(after.defaultAlive, true);
  assert.ok(after.endingCash24 > before.endingCash24);
  assert.ok(after.ltvCacRatio > before.ltvCacRatio);
});

test('4. Monte Carlo simulation is deterministic for identical seed and orders P10 <= P50 <= P90', () => {
  const mcA = runMonteCarlo(PRESETS.ai_devtool, 500, 42);
  const mcB = runMonteCarlo(PRESETS.ai_devtool, 500, 42);
  assert.deepEqual(mcA, mcB);
  for (let m = 0; m <= 24; m++) {
    assert.ok(mcA.p10[m] <= mcA.p50[m] && mcA.p50[m] <= mcA.p90[m]);
  }
});

test('5. Zero-churn edge case does not produce Infinity or NaN in LTV', () => {
  const sim = runSimulation({ ...PRESETS.student_saas, monthlyChurnPct: 0 });
  assert.ok(Number.isFinite(sim.ltv) && sim.ltv > 0);
  assert.ok(Number.isFinite(sim.ltvCacRatio));
});

test('6. CSV and Investor Memo exporters return structured non-empty outputs', () => {
  const sim = runSimulation(PRESETS.ai_devtool);
  const mc = runMonteCarlo(PRESETS.ai_devtool, 200, 42);
  const csv = buildCashflowCsv(sim);
  const memo = buildInvestorMemo(sim, mc);
  assert.equal(csv.split('\n').length, 26); // header + months 0..24
  assert.match(memo, /RunwayLab Financial Stress-Test Snapshot/);
  assert.match(memo, /Monte Carlo/);
});
