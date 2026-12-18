import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFormDXml, decodeXml } from '../src/xml_parser.ts';
import { computeFundingSignalScore, evaluateNoiseFilter } from '../src/filter_and_score.ts';
import { runFormDPipeline } from '../src/pipeline.ts';
import { publishResults } from '../src/main.ts';
import type { Fetcher } from '../src/sec_client.ts';
import type { ParsedFormD } from '../src/types.ts';
const fixture = (name: string) => readFileSync('tests/fixtures/' + name + '.xml', 'utf8');
const safe = fixture('safe'),
  fund = fixture('fund'),
  estate = fixture('estate');
const company = parseFormDXml(safe);
test('X0708 SAFE sales, signer without middle names and issuer office', () => {
  assert.equal(company.entityName, 'ROOSTR INC');
  assert.equal(company.yearOfIncorporation, 2026);
  assert.equal(company.issuerAddress.state, 'CA');
  assert.equal(company.dateOfFirstSale, '2026-12-01');
  assert.equal(company.totalAmountSoldUsd, 250000);
  assert.equal(company.totalRemainingUsd, 0);
  assert.equal(company.totalInvestors, 1);
  assert.match(company.salesClarification, /installments/);
  assert.deepEqual(company.securitiesOffered, [
    'Option/Warrant',
    'Other',
    'Simple Agreement for Future Equity (SAFE)',
  ]);
  assert.equal(company.executives[0].signatureTitle, 'CEO');
  assert.deepEqual(company.executives[0].relationships, ['Executive Officer', 'Director']);
  assert.equal(evaluateNoiseFilter(company).excluded, false);
});
test('entities, amendments, pending sale and formation', () => {
  assert.equal(decodeXml(' &amp;  &lt;&gt;&quot;&apos; &#65;&#x1F600; '), '& <>"\' A😀');
  const d = parseFormDXml(
    safe
      .replace('ROOSTR INC', 'A &amp; B')
      .replace('>D<', '>D/A<')
      .replace('<value>2026-12-01</value>', '<yetToOccur>true</yetToOccur>')
      .replace(
        /<yearOfInc>[\s\S]*?<\/yearOfInc>/,
        '<yearOfInc><yetToBeFormed>true</yetToBeFormed></yearOfInc>',
      ),
  );
  assert.equal(d.entityName, 'A & B');
  assert.ok(d.isAmendment && d.yetToBeFormed);
  assert.equal(d.dateOfFirstSale, null);
  assert.equal(d.yearOfIncorporation, null);
  assert.throws(() => parseFormDXml('<html>blocked</html>'));
});
test('3C indefinite fund, multiple people and residential LP', () => {
  const d = parseFormDXml(fund);
  assert.deepEqual(d.federalExemptions, ['06c', '3C', '3C.1', '3C.7']);
  assert.equal(d.executives.length, 4);
  assert.equal(d.investmentFundType, 'Private Equity Fund');
  assert.ok(d.isIndefiniteOffering && d.isPooledInvestmentFundSecurity);
  assert.equal(d.totalOfferingAmountUsd, null);
  assert.equal(d.totalRemainingUsd, null);
  assert.equal(evaluateNoiseFilter(d).reasons.length, 4);
  const lp = parseFormDXml(estate);
  assert.equal(lp.entityType, 'Limited Partnership');
  assert.ok(lp.overFiveYears);
  assert.equal(evaluateNoiseFilter(lp).category, 'real_estate_or_energy');
  assert.ok(!evaluateNoiseFilter(lp, { excludeRealEstateAndEnergy: false }).excluded);
});
const signals: [Partial<ParsedFormD>, string][] = [
  [{ industryGroupType: 'Pooled Investment Fund' }, 'industry_pooled_investment_fund'],
  [{ investmentFundType: 'Hedge Fund' }, 'industry_pooled_investment_fund'],
  [{ isPooledInvestmentFundSecurity: true }, 'security_pooled_investment_fund'],
  [{ federalExemptions: ['06b', '3C.7'] }, 'exemption_3c_investment_company'],
  [{ entityName: 'North Series 123', industryGroupType: 'Other' }, 'entity_name_fund_or_spv_pattern'],
];
for (const [patch, reason] of signals)
  test(reason + ' ' + Object.keys(patch)[0], () => {
    const doc = { ...company, ...patch };
    assert.deepEqual(evaluateNoiseFilter(doc), {
      excluded: true,
      reasons: [reason],
      category: 'fund_or_spv',
    });
    assert.equal(evaluateNoiseFilter(doc, { excludeFunds: false }).excluded, false);
  });
test('explicit tech exception only applies to name heuristic', () => {
  assert.ok(!evaluateNoiseFilter({ ...company, entityName: 'Moon Fund' }).excluded);
  assert.ok(
    evaluateNoiseFilter({ ...company, entityName: 'Moon Fund', isPooledInvestmentFundSecurity: true })
      .excluded,
  );
});
test('round size edges, tiers, progress and cap', () => {
  const score = (patch: Partial<ParsedFormD>) =>
    computeFundingSignalScore(
      {
        ...company,
        isAmendment: true,
        withinFiveYears: false,
        executives: [],
        totalAmountSoldUsd: 0,
        totalOfferingAmountUsd: 0,
        ...patch,
      },
      '2026-12-18',
      '2026-12-18',
    );
  for (const [amount, expected] of [
    [49999, 35],
    [50000, 45],
    [249999, 45],
    [250000, 55],
    [50000000, 55],
    [50000001, 45],
  ])
    assert.equal(score({ totalOfferingAmountUsd: amount }).score, expected);
  assert.equal(score({ industryGroupType: 'Other' }).score, 26);
  assert.equal(score({}).tier, 'standard');
  assert.equal(score({ totalOfferingAmountUsd: 250000 }).tier, 'warm');
  assert.equal(score({ totalOfferingAmountUsd: 250000, totalAmountSoldUsd: 124999 }).score, 65);
  const hot = score({
    totalOfferingAmountUsd: 250000,
    totalAmountSoldUsd: 125000,
    executives: company.executives,
  });
  assert.equal(hot.score, 75);
  assert.equal(hot.tier, 'hot');
  assert.equal(score(company).score, 100);
});
function hit(i: number) {
  const adsh = '0002171155-26-' + String(i).padStart(6, '0');
  return {
    _id: adsh + (i === 1 ? '' : ':primary_doc.xml'),
    _source: { adsh, ciks: ['0002171155'], form: 'D', file_date: i === 4 ? '2026-12-18' : '2026-12-17' },
  };
}
function mock(docs: string[], pages: string[] = [], paginate = false): Fetcher {
  let i = 0;
  return async (url, init) => {
    assert.ok(init.signal);
    if (url.startsWith('https://efts.sec.gov/')) {
      const p = new URL(url).searchParams;
      pages.push(p.get('from')!);
      assert.equal(p.get('size'), '50');
      let hits = docs.map((_, j) => hit(j + 1));
      if (paginate) {
        assert.equal(p.get('forms'), 'D,D/A');
        assert.equal(p.get('q'), 'AI');
        assert.equal(p.get('startdt'), '2026-12-12');
        hits = p.get('from') === '0' ? Array(50).fill(hit(1)) : hits.slice(1);
      }
      return Response.json({ hits: { total: { value: paginate ? 49 + docs.length : docs.length }, hits } });
    }
    assert.ok(url.endsWith('/2171155/000217115526' + String(++i).padStart(6, '0') + '/primary_doc.xml'));
    return new Response(docs[i - 1]);
  };
}
const sink = (events: string[]) => ({
  async pushData(_: unknown, event: string) {
    events.push(event);
  },
  async setValue(key: string) {
    events.push(key);
  },
});
test('pagination, duplicate accessions, filters, recovery, sort before cap and billing', async () => {
  const pages: string[] = [];
  const weak = safe.replaceAll('250000', '0');
  const result = await runFormDPipeline(
    {
      query: 'AI',
      includeAmendments: true,
      endDate: '2026-12-18',
      maxLeads: 2,
      industries: ['TECH'],
      states: ['ca'],
    },
    { fetcher: mock([weak, fund, estate, safe, 'invalid', safe], pages, true) },
  );
  assert.deepEqual(pages, ['0', '50']);
  const s = result.summary;
  assert.deepEqual(
    [
      s.inspectedFilings,
      s.filteredOutFunds,
      s.filteredOutRealEstate,
      s.filteredOutOther,
      s.truncated,
      s.matchedLeads,
      s.warnings.length,
    ],
    [6, 1, 1, 1, 1, 2, 1],
  );
  assert.deepEqual(
    result.leads.map((l) => l.fileDate),
    ['2026-12-18', '2026-12-17'],
  );
  assert.deepEqual(
    result.leads.map((l) => l.signalScore),
    [100, 100],
  );
  const events: string[] = [];
  await publishResults(result, sink(events));
  assert.deepEqual(events, ['startup-funding-lead', 'startup-funding-lead', 'OUTPUT']);
});
test('indefinite uses sold, inspection bound, no charges for empty output', async () => {
  const result = await runFormDPipeline(
    { excludeFunds: false, minOfferingAmount: 230842063, maxFilingsToInspect: 1 },
    { fetcher: mock([fund, safe]) },
  );
  assert.equal(result.summary.inspectedFilings, 1);
  assert.equal(result.leads.length, 0);
  const events: string[] = [];
  await publishResults(result, sink(events));
  assert.deepEqual(events, ['OUTPUT']);
  const allowed = await runFormDPipeline(
    { excludeFunds: false, minOfferingAmount: 230842062 },
    { fetcher: mock([fund]) },
  );
  assert.equal(allowed.leads.length, 1);
});
test('invalid dates and caps fail before network', async () => {
  for (const input of [
    { endDate: '2026-02-29' },
    { daysBack: 91 },
    { maxLeads: 101 },
    { maxFilingsToInspect: 251 },
    { minSignalScore: -1 },
  ])
    await assert.rejects(runFormDPipeline(input));
});

test('transient SEC response retries and permanent errors stop immediately', async () => {
  let attempts = 0;
  const fetcher: Fetcher = async () => {
    attempts++;
    if (attempts === 1) return new Response('', { status: 429 });
    return Response.json({ hits: { total: 0, hits: [] } });
  };
  const { summary } = await runFormDPipeline({}, { fetcher });
  assert.equal(attempts, 2);
  assert.equal(summary.inspectedFilings, 0);
  await assert.rejects(
    runFormDPipeline({}, { fetcher: async () => {
      attempts++;
      return new Response('', { status: 403 });
    } }),
    /403/,
  );
  assert.equal(attempts, 3);
});
