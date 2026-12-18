import type { ActorInput, FilterAuditSummary, StartupFundingLead } from './types.ts';
import { searchFormDFilings, fetchPrimaryDocXml, type Fetcher } from './sec_client.ts';
import { parseFormDXml } from './xml_parser.ts';
import { evaluateNoiseFilter, computeFundingSignalScore, isExecutive } from './filter_and_score.ts';

function date(s: string) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(s) ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    throw Error('Invalid UTC date: ' + s);
  return s;
}
function bounded(n: number, min: number, max: number) {
  if (!Number.isInteger(n) || n < min || n > max)
    throw Error('Expected integer between ' + min + ' and ' + max);
  return n;
}
export async function runFormDPipeline(
  input: ActorInput = {},
  options: { fetcher?: Fetcher; referenceDate?: Date } = {},
) {
  const now = options.referenceDate ?? new Date();
  const endDate = date(input.endDate ?? now.toISOString().slice(0, 10));
  const days = bounded(input.daysBack ?? 7, 1, 90);
  const startDate = date(
    input.startDate ?? new Date(Date.parse(endDate) - (days - 1) * 86400000).toISOString().slice(0, 10),
  );
  if (startDate > endDate) throw Error('startDate must precede or equal endDate');
  const maxLeads = bounded(input.maxLeads ?? 25, 1, 100),
    maxFilingsToInspect = bounded(input.maxFilingsToInspect ?? 80, 1, 250);
  const minSold = input.minAmountSold ?? 0,
    minOffer = input.minOfferingAmount ?? 0,
    minScore = input.minSignalScore ?? 0;
  if (![minSold, minOffer, minScore].every((x) => Number.isFinite(x) && x >= 0) || minScore > 100)
    throw Error('Invalid amount or score');
  const industries = input.industries?.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const states = input.states?.map((s) => s.trim().toUpperCase());
  if (states?.some((s) => !/^[A-Z]{2}$/.test(s))) throw Error('Expected two-letter state codes');
  const { hits, totalHits } = await searchFormDFilings({
    ...input,
    startDate,
    endDate,
    maxFilingsToInspect,
    fetcher: options.fetcher,
  });
  const summary: FilterAuditSummary = {
    totalHits,
    inspectedFilings: 0,
    matchedLeads: 0,
    filteredOutFunds: 0,
    filteredOutRealEstate: 0,
    filteredOutOther: 0,
    truncated: 0,
    topIndustries: {},
    warnings: [],
  };
  const candidates: StartupFundingLead[] = [];
  for (const hit of hits) {
    summary.inspectedFilings++;
    try {
      const doc = parseFormDXml(
        await fetchPrimaryDocXml(hit.primaryDocUrl, input.userAgent, options.fetcher),
      );
      const noise = evaluateNoiseFilter(doc, input);
      if (noise.excluded) {
        if (noise.category === 'fund_or_spv') summary.filteredOutFunds++;
        else summary.filteredOutRealEstate++;
        continue;
      }
      const { score, tier, reasons } = computeFundingSignalScore(doc, hit.fileDate, now);
      const { city, state } = doc.issuerAddress;
      const offering = doc.isIndefiniteOffering ? doc.totalAmountSoldUsd : (doc.totalOfferingAmountUsd ?? 0);
      if (
        (doc.isAmendment && !input.includeAmendments) ||
        (industries?.length && !industries.some((i) => doc.industryGroupType.toLowerCase().includes(i))) ||
        (states?.length && !states.includes(state.toUpperCase())) ||
        doc.totalAmountSoldUsd < minSold ||
        offering < minOffer ||
        score < minScore
      ) {
        summary.filteredOutOther++;
        continue;
      }
      const person =
        doc.executives.find((p) => isExecutive(p) && p.signatureTitle) ??
        doc.executives.find(isExecutive) ??
        doc.executives[0];
      candidates.push({
        ...doc,
        companyName: doc.entityName,
        industryGroup: doc.industryGroupType,
        issuerState: state,
        issuerLocation: [city, state].filter(Boolean).join(', '),
        leadExecutive: person?.fullName || doc.signer.name,
        accessionNumber: hit.accessionNumber,
        fileDate: hit.fileDate,
        filingUrl: hit.filingIndexUrl,
        primaryDocUrl: hit.primaryDocUrl,
        signalScore: score,
        signalTier: tier,
        signalReasons: reasons,
        category: noise.category,
        noiseReasons: noise.reasons,
      });
    } catch (error) {
      summary.filteredOutOther++;
      summary.warnings.push(hit.accessionNumber + ' ' + String(error));
    }
  }
  const leads = candidates
    .sort((a, b) => b.signalScore - a.signalScore || b.fileDate.localeCompare(a.fileDate))
    .slice(0, maxLeads);
  summary.matchedLeads = leads.length;
  summary.truncated = candidates.length - leads.length;
  const counts = new Map<string, number>();
  for (const lead of leads) counts.set(lead.industryGroup, (counts.get(lead.industryGroup) ?? 0) + 1);
  summary.topIndustries = Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]));
  return { leads, summary };
}
