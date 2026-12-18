import { Actor } from 'apify';
import { pathToFileURL } from 'node:url';
import { runFormDPipeline } from './pipeline.ts';
import type { ActorInput, StartupFundingLead, FilterAuditSummary } from './types.ts';

export async function publishResults(
  { leads, summary }: { leads: StartupFundingLead[]; summary: FilterAuditSummary },
  actor: {
    pushData: (lead: StartupFundingLead, event: string) => Promise<unknown>;
    setValue: (key: string, value: FilterAuditSummary) => Promise<unknown>;
  } = Actor,
) {
  for (const lead of leads) await actor.pushData(lead, 'startup-funding-lead');
  await actor.setValue('OUTPUT', summary);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await Actor.init();
  try {
    const input = await Actor.getInput<ActorInput>();
    await publishResults(await runFormDPipeline(input ?? {}));
    await Actor.exit();
  } catch (error) {
    await Actor.fail({ statusMessage: String(error) });
  }
}
