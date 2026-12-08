import { describe, expect, it } from 'vitest';
import { analyze, loadPack } from '../../src/engine/analyze';
import { matchRules } from '../../src/engine/match';
import { segment } from '../../src/engine/text';

const DOMAIN_MATRIX: Array<{ domain: string; phrasings: string[] }> = [
  {
    domain: 'mobile application',
    phrasings: [
      'Build a mobile app for customers. Budget is ₹40k–₹60k.',
      'We need an iOS and Android mobile application for students. Completed before 25/12/2026.',
      'Develop a customer loyalty app with offline caching and push alerts.',
    ],
  },
  {
    domain: 'branding package',
    phrasings: [
      'Create a branding package for clients. Launch on 03/04/2027.',
      'We need a complete brand identity for our clinic. Budget is maybe 30k.',
      'Design a startup brand refresh for internal team.',
    ],
  },
  {
    domain: 'video production',
    phrasings: [
      'Produce a product launch video for customers. Budget is €5,000.',
      'Need a 2-minute explainer video production for clients. Due 2026-11-30.',
      'Create a customer onboarding video with subtitles and motion graphics.',
    ],
  },
  {
    domain: 'consulting engagement',
    phrasings: [
      'Run a security consulting engagement for internal team. Deadline is 18 Oct 2026.',
      'We need a cloud migration audit for employees. Do not include implementation.',
      'Provide a quarterly architecture consulting engagement.',
    ],
  },
  {
    domain: 'event planning',
    phrasings: [
      'Organize an annual developer event for students. Budget is ₹80,000.',
      'Need corporate event planning for clients. Completed before 25/12/2026.',
      'Plan a regional partner summit event with registration and catering.',
    ],
  },
  {
    domain: 'analytics/data project',
    phrasings: [
      'Build an analytics dashboard for internal team. Include CSV export, filtering and alerts.',
      'We need a customer churn data project for employees. Budget is $12k.',
      'Create a sales analytics project with automated weekly reports.',
    ],
  },
  {
    domain: 'research report',
    phrasings: [
      'Deliver a market research report for clients. Due 2026-09-15.',
      'Need a competitive UX research report for internal team.',
      'Prepare an accessibility audit report. Budget is £4,500.',
    ],
  },
  {
    domain: 'marketing campaign',
    phrasings: [
      'Launch a Q4 marketing campaign for customers. Budget is $15k.',
      'Need a social media campaign for students. No paid ads required.',
      'Run a product launch campaign for clients. Ready before 20 Nov 2026.',
    ],
  },
  {
    domain: 'training workshop',
    phrasings: [
      'Facilitate a TypeScript training workshop for employees. Completed by 12 Sep 2026.',
      'Need an executive AI literacy workshop for clients.',
      'Deliver a hands-on security workshop for internal team.',
    ],
  },
  {
    domain: 'physical product design',
    phrasings: [
      'Create a wearable hardware product design for customers. Budget is $25,000.',
      'Need an ergonomic packaging prototype for clients. Launch on 03/04/2027.',
      'Develop an industrial enclosure product design. Do not include tooling.',
    ],
  },
];

describe('General pack domain-neutrality across 10 non-website domains (Task 4)', () => {
  it('routes all 30 non-website phrasings to General, excludes website-only slots, keeps ranges/ambiguous dates unclear, and avoids glue BR-000', () => {
    for (const { domain, phrasings } of DOMAIN_MATRIX) {
      for (const src of phrasings) {
        const res = analyze(src);
        expect(res.packId, `${domain}: ${src}`).toBe('general');
        const slotIds = res.brief.fields.map(f => f.slot);
        for (const webOnly of ['pages', 'cms', 'seo', 'hosting', 'domain']) {
          expect(slotIds).not.toContain(webOnly);
        }
        expect(res.brief.fields.find(f => f.slot === 'deliverable')?.status, src).toBe('settled');
        // No BR-000 on isolated stop words
        for (const r of res.diagnostics.filter(d => d.ruleId === 'BR-000')) {
          expect(['with', 'for', 'a', 'an', 'the', 'and', 'or', 'i']).not.toContain(r.quote?.text.toLowerCase());
        }
        // Budget ranges and locale-ambiguous dates must never settle
        if (src.includes('₹40k–₹60k') || src.includes('maybe')) {
          expect(res.brief.fields.find(f => f.slot === 'budget')?.status, src).toBe('unresolved');
        }
        if (src.includes('03/04/2027')) {
          expect(res.brief.fields.find(f => f.slot === 'deadline')?.status, src).toBe('unresolved');
        }
        // Definition of done must stay unresolved when not stated
        expect(res.brief.fields.find(f => f.slot === 'done')?.status, src).toBe('unresolved');
      }
    }
  });

  it('mutation check: removing BR-303 (audience) from general pack causes audience rule matching to fail', () => {
    const general = structuredClone(loadPack('general'));
    const clause = segment('Build a mobile app for customers.')[0]!;
    expect(matchRules(general, clause).some(m => m.rule.id === 'BR-303')).toBe(true);
    general.rules = general.rules.filter(r => r.id !== 'BR-303');
    expect(matchRules(general, clause).some(m => m.rule.id === 'BR-303')).toBe(false);
  });
});
