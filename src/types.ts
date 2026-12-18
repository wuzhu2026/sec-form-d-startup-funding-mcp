export interface ActorInput {
  daysBack?: number;
  startDate?: string;
  endDate?: string;
  query?: string;
  includeAmendments?: boolean;
  excludeFunds?: boolean;
  excludeRealEstateAndEnergy?: boolean;
  industries?: string[];
  states?: string[];
  minAmountSold?: number;
  minOfferingAmount?: number;
  maxLeads?: number;
  maxFilingsToInspect?: number;
  minSignalScore?: number;
  userAgent?: string;
}
export interface SecEftsHit {
  accessionNumber: string;
  cik: string;
  form: 'D' | 'D/A';
  fileDate: string;
  xmlFileName: string;
  primaryDocUrl: string;
  filingIndexUrl: string;
}
export interface ExecutivePerson {
  fullName: string;
  firstName: string;
  lastName: string;
  relationships: string[];
  titleClarification: string;
  city: string;
  state: string;
  signatureTitle?: string;
}
export interface ParsedFormD {
  submissionType: SecEftsHit['form'];
  isAmendment: boolean;
  cik: string;
  entityName: string;
  entityType: string;
  jurisdictionOfInc: string;
  yearOfIncorporation: number | null;
  withinFiveYears: boolean;
  overFiveYears: boolean;
  yetToBeFormed: boolean;
  issuerAddress: { street1: string; city: string; state: string; zipCode: string; phone: string };
  industryGroupType: string;
  investmentFundType: string;
  revenueRange: string;
  federalExemptions: string[];
  dateOfFirstSale: string | null;
  securitiesOffered: string[];
  descriptionOfOtherType: string;
  isPooledInvestmentFundSecurity: boolean;
  minimumInvestmentAcceptedUsd: number | null;
  totalOfferingAmountUsd: number | null;
  isIndefiniteOffering: boolean;
  totalAmountSoldUsd: number;
  totalRemainingUsd: number | null;
  salesClarification: string;
  totalInvestors: number | null;
  hasNonAccreditedInvestors: boolean;
  signer: { name: string; title: string; date: string };
  executives: ExecutivePerson[];
}
export type Category = 'operating_startup' | 'fund_or_spv' | 'real_estate_or_energy';
export interface StartupFundingLead extends ParsedFormD {
  accessionNumber: string;
  companyName: string;
  industryGroup: string;
  issuerState: string;
  issuerLocation: string;
  leadExecutive: string;
  fileDate: string;
  filingUrl: string;
  primaryDocUrl: string;
  signalScore: number;
  signalTier: 'hot' | 'warm' | 'standard';
  signalReasons: string[];
  category: Category;
  noiseReasons: string[];
}
export interface FilterAuditSummary {
  totalHits: number;
  inspectedFilings: number;
  matchedLeads: number;
  filteredOutFunds: number;
  filteredOutRealEstate: number;
  filteredOutOther: number;
  truncated: number;
  topIndustries: Record<string, number>;
  warnings: string[];
}
