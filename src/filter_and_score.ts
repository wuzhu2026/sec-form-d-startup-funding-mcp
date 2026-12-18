import type { ActorInput, Category, ParsedFormD, ExecutivePerson } from './types.ts';
const tech = /technology|biotech|health care|computers|telecommunications|pharmaceuticals|medical|software/i;
const estateEnergy =
  /^(Residential|Commercial|Construction|REITS and Finance|Other Real Estate|Oil and Gas|Energy Conservation|Coal Mining)$/i;
const fundName =
  /\b(fund|spv|feeder|offshore|master fund|venture partners|capital partners|investment partners|holdings lp|opportunity fund|series\s+\d+)\b/i;
export function evaluateNoiseFilter(doc: ParsedFormD, options: ActorInput = {}) {
  const reasons: string[] = [];
  const industry = doc.industryGroupType;
  if (industry === 'Pooled Investment Fund' || doc.investmentFundType)
    reasons.push('industry_pooled_investment_fund');
  if (doc.isPooledInvestmentFundSecurity) reasons.push('security_pooled_investment_fund');
  if (doc.federalExemptions.some((e) => /^3C/i.test(e))) reasons.push('exemption_3c_investment_company');
  const name = /Limited Partnership|Trust/i.test(doc.entityType)
    ? doc.entityName.replace(/L\.P\./gi, 'LP')
    : doc.entityName;
  if (fundName.test(name) && !tech.test(industry)) reasons.push('entity_name_fund_or_spv_pattern');
  const fund = reasons.length > 0,
    estate = estateEnergy.test(industry);
  if (estate) reasons.push('industry_real_estate_or_energy');
  const excludeFund = fund && options.excludeFunds !== false,
    excludeEstate = estate && options.excludeRealEstateAndEnergy !== false;
  const category: Category =
    excludeFund || (fund && !excludeEstate)
      ? 'fund_or_spv'
      : estate
        ? 'real_estate_or_energy'
        : 'operating_startup';
  return { excluded: excludeFund || excludeEstate, reasons, category };
}
export const isExecutive = (p: ExecutivePerson) =>
  /Executive Officer|\bCEO\b|Founder|President/i.test(
    [...p.relationships, p.titleClarification, p.signatureTitle].join(' '),
  );
export function computeFundingSignalScore(
  doc: ParsedFormD,
  _fileDate: string,
  _referenceDate: string | Date = new Date(),
) {
  let score = 20;
  const reasons = ['base +20'];
  function add(points: number, label: string) {
    score += points;
    reasons.push(label + ' +' + points);
  }
  if (!doc.isAmendment) add(15, 'new filing');
  const industry = doc.industryGroupType;
  if (tech.test(industry) || /^(Manufacturing|Business Services)$/i.test(industry))
    add(15, 'growth industry');
  else if (evaluateNoiseFilter(doc).category === 'operating_startup') add(6, 'other operating industry');
  const sold = doc.totalAmountSoldUsd,
    offered = doc.totalOfferingAmountUsd ?? 0,
    basis = Math.max(sold, offered);
  if (basis >= 50000) add(basis >= 250000 && basis <= 50000000 ? 20 : 10, 'round size');
  if (sold > 0) {
    add(10, 'sales reported');
    if (offered > 0 && sold / offered >= 0.5) add(5, 'at least half sold');
  }
  if (doc.withinFiveYears || doc.yetToBeFormed) add(10, 'young issuer');
  if (doc.executives.some(isExecutive)) add(5, 'executive identified');
  score = Math.min(100, Math.max(0, score));
  const tier = score >= 75 ? ('hot' as const) : score >= 55 ? ('warm' as const) : ('standard' as const);
  return { score, tier, reasons };
}
