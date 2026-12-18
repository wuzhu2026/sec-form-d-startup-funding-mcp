import type { ParsedFormD } from './types.ts';

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function decodeXml(s: string) {
  return s
    .replace(/&(amp|lt|gt|quot|apos|#x[\da-fA-F]+|#\d+);/g, (_, key: string) => {
      if (key in entities) return entities[key];
      const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : '�';
    })
    .replace(/\s+/g, ' ')
    .trim();
}
// Only constant X0708 element names are passed to these scoped selectors.
function blocks(xml: string, tag: string) {
  return Array.from(
    xml.matchAll(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'g')),
    (m) => m[1],
  );
}
const block = (x: string, t: string) => blocks(x, t)[0] ?? '';
const value = (x: string, t: string) => decodeXml(block(x, t));
const yes = (x: string, t: string) => /^(true|1)$/i.test(value(x, t));
function amount(x: string, t: string) {
  const s = value(x, t).replace(/[$,]/g, '');
  return s && Number.isFinite(Number(s)) ? Number(s) : null;
}
const normalize = (s: string) =>
  s
    .replace(/^\/s\//i, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
export function parseFormDXml(xml: string): ParsedFormD {
  xml = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(\/?)[\w.-]+:/g, '<$1')
    .replace(/<[\w.-]+\s*\/>/g, '');
  const issuer = block(xml, 'primaryIssuer'),
    address = block(issuer, 'issuerAddress'),
    year = block(issuer, 'yearOfInc');
  const data = block(xml, 'offeringData'),
    sales = block(data, 'offeringSalesAmounts'),
    types = block(data, 'typesOfSecuritiesOffered'),
    first = block(data, 'dateOfFirstSale');
  const submissionType = value(xml, 'submissionType'),
    cik = value(issuer, 'cik'),
    entityName = value(issuer, 'entityName'),
    sold = amount(sales, 'totalAmountSold');
  if (
    (submissionType !== 'D' && submissionType !== 'D/A') ||
    !/^\d{1,10}$/.test(cik) ||
    !entityName ||
    sold === null ||
    !value(data, 'industryGroupType') ||
    !xml.includes('</edgarSubmission>')
  )
    throw Error('Incomplete Form D XML');
  const sig = block(block(data, 'signatureBlock'), 'signature');
  const signer = {
    name: value(sig, 'nameOfSigner') || value(sig, 'signatureName'),
    title: value(sig, 'signatureTitle'),
    date: value(sig, 'signatureDate'),
  };
  const executives = blocks(xml, 'relatedPersonInfo').map((p) => {
    const firstName = value(p, 'firstName'),
      lastName = value(p, 'lastName');
    const fullName = [firstName, value(p, 'middleName'), lastName, value(p, 'suffix')]
      .filter(Boolean)
      .join(' ');
    const matches =
      normalize(signer.name) &&
      [fullName, firstName + ' ' + lastName].some((n) => normalize(n) === normalize(signer.name));
    return {
      fullName,
      firstName,
      lastName,
      relationships: blocks(p, 'relationship').map(decodeXml),
      titleClarification: value(p, 'relationshipClarification'),
      city: value(p, 'city'),
      state: value(p, 'stateOrCountry'),
      signatureTitle: matches ? signer.title : undefined,
    };
  });
  const labels = {
    isEquityType: 'Equity',
    isDebtType: 'Debt',
    isOptionToAcquireType: 'Option/Warrant',
    isPooledInvestmentFundType: 'Pooled Investment Fund',
    isOtherType: 'Other',
  };
  const securitiesOffered = Object.entries(labels)
    .filter(([tag]) => yes(types, tag))
    .map(([, label]) => label);
  const descriptionOfOtherType = value(types, 'descriptionOfOtherType');
  if (descriptionOfOtherType) securitiesOffered.push(descriptionOfOtherType);
  return {
    submissionType,
    isAmendment: submissionType === 'D/A' || yes(data, 'isAmendment'),
    cik,
    entityName,
    entityType: value(issuer, 'entityType'),
    jurisdictionOfInc: value(issuer, 'jurisdictionOfInc'),
    yearOfIncorporation: amount(year, 'value'),
    withinFiveYears: yes(year, 'withinFiveYears'),
    overFiveYears: yes(year, 'overFiveYears'),
    yetToBeFormed: yes(year, 'yetToBeFormed'),
    issuerAddress: {
      street1: value(address, 'street1'),
      city: value(address, 'city'),
      state: value(address, 'stateOrCountry'),
      zipCode: value(address, 'zipCode'),
      phone: value(issuer, 'issuerPhoneNumber'),
    },
    industryGroupType: value(data, 'industryGroupType'),
    investmentFundType: value(block(data, 'investmentFundInfo'), 'investmentFundType'),
    revenueRange: value(data, 'revenueRange'),
    federalExemptions: blocks(block(data, 'federalExemptionsExclusions'), 'item').map(decodeXml),
    dateOfFirstSale: yes(first, 'yetToOccur') ? null : value(first, 'value') || null,
    securitiesOffered,
    descriptionOfOtherType,
    isPooledInvestmentFundSecurity: yes(types, 'isPooledInvestmentFundType'),
    minimumInvestmentAcceptedUsd: amount(data, 'minimumInvestmentAccepted'),
    totalOfferingAmountUsd: amount(sales, 'totalOfferingAmount'),
    isIndefiniteOffering: /^indefinite$/i.test(value(sales, 'totalOfferingAmount')),
    totalAmountSoldUsd: sold,
    totalRemainingUsd: amount(sales, 'totalRemaining'),
    salesClarification: value(sales, 'clarificationOfResponse'),
    totalInvestors: amount(data, 'totalNumberAlreadyInvested'),
    hasNonAccreditedInvestors: yes(data, 'hasNonAccreditedInvestors'),
    signer,
    executives,
  };
}
