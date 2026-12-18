import { parseArgs } from 'node:util';
import { runFormDPipeline } from './pipeline.ts';
import type { ActorInput } from './types.ts';
const numeric = [
  'days',
  'days-back',
  'max-leads',
  'max-filings-to-inspect',
  'min-amount-sold',
  'min-offering-amount',
  'min-signal-score',
];
const strings = ['query', 'states', 'industries', 'start-date', 'end-date', 'user-agent'];
const flags = ['include-amendments', 'include-funds', 'include-real-estate-and-energy', 'json'];
const { values } = parseArgs({
  options: Object.fromEntries(
    [...numeric, ...strings, ...flags].map((key) => [
      key,
      { type: flags.includes(key) ? ('boolean' as const) : ('string' as const) },
    ]),
  ),
});
const input: ActorInput = {};
for (const [key, v] of Object.entries(values)) {
  if (key === 'json') continue;
  if (key === 'include-funds') input.excludeFunds = false;
  else if (key === 'include-real-estate-and-energy') input.excludeRealEstateAndEnergy = false;
  else {
    const field = key === 'days' ? 'daysBack' : key.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    Object.assign(input, {
      [field]: numeric.includes(key)
        ? Number(v)
        : ['states', 'industries'].includes(key)
          ? String(v).split(',')
          : v,
    });
  }
}
const result = await runFormDPipeline(input);
if (values.json) console.log(JSON.stringify(result, null, 2));
else {
  console.table(result.leads, [
    'companyName',
    'signalScore',
    'industryGroup',
    'totalAmountSoldUsd',
    'leadExecutive',
    'issuerLocation',
    'fileDate',
  ]);
  console.log(result.summary);
}
