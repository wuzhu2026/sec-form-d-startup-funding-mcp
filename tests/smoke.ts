import assert from 'node:assert/strict';
import { runFormDPipeline } from '../src/pipeline.ts';
const { leads, summary } = await runFormDPipeline({ daysBack: 7, maxLeads: 8, maxFilingsToInspect: 30 });
console.log(summary);
assert.ok(leads.length >= 1 && leads.length <= 8);
for (const l of leads) {
  assert.equal(l.category, 'operating_startup');
  assert.notEqual(l.industryGroup, 'Pooled Investment Fund');
  assert.match(l.cik, /^\d{1,10}$/);
  assert.match(
    l.filingUrl,
    /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d{2}-\d{6}-index\.html$/,
  );
  assert.ok(Number.isInteger(l.signalScore) && l.signalScore >= 0 && l.signalScore <= 100);
  console.log(l.companyName, l.signalScore, l.filingUrl);
}
