import { setTimeout as sleep } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import type { ActorInput, SecEftsHit } from './types.ts';
export const DEFAULT_AGENT = 'WuzhuSecFormDMcp/1.0 (wuzhu2026@gmail.com)';
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
let nextStart = 0;
async function request(url: string, agent = DEFAULT_AGENT, fetcher: Fetcher = fetch) {
  for (let attempt = 0; ; attempt++) {
    while (performance.now() < nextStart) await sleep(Math.ceil(nextStart - performance.now()));
    nextStart = performance.now() + 170;
    let status = 0;
    try {
      const response = await fetcher(url, {
        headers: { 'User-Agent': agent },
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
      if (response.ok) return await response.text();
      status = response.status;
      await response.body?.cancel();
      throw Error('SEC HTTP ' + status);
    } catch (error) {
      if (attempt >= 3 || (status !== 0 && status !== 429 && status !== 503)) throw error;
      await sleep(1000 * 2 ** attempt);
    }
  }
}
interface RawHit {
  _id: string;
  _source: { adsh: string; ciks: string[]; form: string; file_date: string };
}
type SearchParams = Pick<ActorInput, 'includeAmendments' | 'query' | 'maxFilingsToInspect' | 'userAgent'> & {
  startDate: string;
  endDate: string;
  fetcher?: Fetcher;
};
export async function searchFormDFilings(p: SearchParams) {
  const limit = Math.min(250, p.maxFilingsToInspect ?? 80),
    hits: SecEftsHit[] = [],
    seen = new Set<string>();
  let totalHits = 0;
  for (let from = 0; from < limit; from += 50) {
    const url = new URL('https://efts.sec.gov/LATEST/search-index');
    url.search = new URLSearchParams({
      forms: p.includeAmendments ? 'D,D/A' : 'D',
      dateRange: 'custom',
      startdt: p.startDate,
      enddt: p.endDate,
      from: String(from),
      size: '50',
    }).toString();
    if (p.query) url.searchParams.set('q', p.query);
    const result = JSON.parse(await request(url.href, p.userAgent, p.fetcher));
    if (result.timed_out || result._shards?.failed) throw Error('Incomplete SEC search');
    // EFTS can return 100 rows even with size=50. Keep offsets disjoint.
    const page: RawHit[] = result.hits.hits.slice(0, 50);
    totalHits = Number(result.hits.total.value ?? result.hits.total);
    for (const hit of page) {
      const { adsh, ciks, form, file_date } = hit._source,
        cik = ciks?.[0];
      const xmlFileName = hit._id.includes(':') ? hit._id.split(':')[1] : 'primary_doc.xml';
      if (
        !/^\d{1,10}$/.test(cik) ||
        !/^\d{10}-\d{2}-\d{6}$/.test(adsh) ||
        !/^[-\w.]+\.xml$/i.test(xmlFileName) ||
        seen.has(adsh) ||
        (form !== 'D' && !(p.includeAmendments && form === 'D/A'))
      )
        continue;
      seen.add(adsh);
      const base =
        'https://www.sec.gov/Archives/edgar/data/' +
        String(parseInt(cik, 10)) +
        '/' +
        adsh.replace(/-/g, '') +
        '/';
      hits.push({
        accessionNumber: adsh,
        cik,
        form,
        fileDate: file_date,
        xmlFileName,
        primaryDocUrl: base + xmlFileName,
        filingIndexUrl: base + adsh + '-index.html',
      });
      if (hits.length >= limit) break;
    }
    if (!page.length || from + 50 >= totalHits || hits.length >= limit) break;
  }
  return { totalHits, hits };
}
export function fetchPrimaryDocXml(url: string, userAgent = DEFAULT_AGENT, fetcher?: Fetcher) {
  return request(url, userAgent, fetcher);
}
