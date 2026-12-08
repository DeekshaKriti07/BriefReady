import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';

const DELIVERABLE_CASES = [
  'build a music player website',
  'create a portfolio website',
  'need an ecommerce website',
  'we want a SaaS marketing site',
  'develop a booking web app',
  'design a restaurant website',
  'launch a company website',
  'build a blog website',
  'create a photography website',
  'need a landing page',
  'build an online store website',
  'make a podcast website',
  'design a fitness studio website',
  'build a real estate web application',
  'create a clinic website',
  'need a consulting website',
  'develop an educational portal website',
  'build a nonprofit website',
  'create a product launch site',
  'design an agency website',
  'build a community forum website',
  'create a SaaS dashboard web app',
  'need a wedding photography site',
  'build an event registration website',
  'create a travel blog website',
];

const PAGE_CASES: Array<[string, string]> = [
  ['website with 5 pages', '5'],
  ['a five-page website', '5'],
  ['website with five pages', '5'],
  ['build a 1-page landing site', '1'],
  ['need a one-page website', '1'],
  ['website with 3 pages', '3'],
  ['three-page portfolio website', '3'],
  ['website with 4 pages', '4'],
  ['four pages for our site', '4'],
  ['website with 6 pages', '6'],
  ['six-page company website', '6'],
  ['website with 7 pages', '7'],
  ['seven pages total', '7'],
  ['website with 8 pages', '8'],
  ['eight-page marketing site', '8'],
  ['website with 10 pages', '10'],
  ['ten-page corporate website', '10'],
  ['website with 12 pages', '12'],
  ['twelve pages needed', '12'],
  ['website with 15 pages', '15'],
  ['fifteen-page website', '15'],
  ['website with 20 pages', '20'],
  ['twenty pages in total', '20'],
  ['home, about, services, blog and contact pages', '5'],
  ['five pages, not eight', '5'],
];

const FEATURE_CASES = [
  'website to save music, download music, like music, play music',
  'we need users to save, download, like and play music on the website',
  'website to upload, edit and delete photos',
  'website with contact form and blog',
  'website including search, filtering and user login',
  'website with newsletter signup, dark mode and testimonials',
  'website to browse products, add to cart and checkout',
  'website supporting user profiles, comments and bookmarks',
  'website with booking calendar and payment integration',
  'website allowing users to create, share and export playlists',
  'website with contact form, FAQ and gallery',
  'website to view, filter and download PDF reports',
  'website with live chat and appointment scheduling',
  'website supporting audio streaming and offline caching',
  'website with admin dashboard, analytics and user roles',
  'website to register, sign in and reset password',
  'website with product catalog and wishlist',
  'website including event calendar and ticket booking',
  'website to upload videos, tag clips and share links',
  'website with search bar and category filters',
  'website supporting multi-language switcher and dark mode',
  'website with donation form and volunteer signup',
  'website to track orders, view invoices and download receipts',
  'website with interactive map and store locator',
  'website including customer reviews and rating stars',
  'website to submit inquiries and upload attachments',
  'website with blog, RSS feed and social sharing',
  'website supporting CSV import and PDF export',
  'website with member directory and messaging',
  'website to schedule classes and manage bookings',
];

const DEADLINE_CASES: Array<[string, string]> = [
  ['website completed before 25/12/2026', '2026-12-25'],
  ['website must be ready before 25/12/2026', '2026-12-25'],
  ['website launch on 2026-12-25', '2026-12-25'],
  ['website due 25-12-2026', '2026-12-25'],
  ['website ready by 20 Dec 2026', '2026-12-20'],
  ['website needed by 15 Jan 2027', '2027-01-15'],
  ['website launch on 15/03/2026', '2026-03-15'],
  ['website completed by 20/11/2026', '2026-11-20'],
  ['website due before 2026-06-30', '2026-06-30'],
  ['website must launch on 14 Feb 2026', '2026-02-14'],
  ['website ready before 05-05-2026', '2026-05-05'],
  ['website deadline is 31/08/2026', '2026-08-31'],
  ['website completed by 12 Sep 2026', '2026-09-12'],
  ['website due 2026-10-01', '2026-10-01'],
  ['website needed before 18/04/2026', '2026-04-18'],
  ['website launch by 22 Jul 2026', '2026-07-22'],
  ['website ready on 09/09/2026', '2026-09-09'],
  ['website completed before 2026-11-20', '2026-11-20'],
  ['website due on 23-12-2026', '2026-12-23'],
  ['website must be ready by 28 Feb 2026', '2026-02-28'],
  ['website launch on 19 May 2026', '2026-05-19'],
  ['website completed by 2026-07-04', '2026-07-04'],
  ['website deadline 11/11/2026', '2026-11-11'],
  ['website ready before 30/06/2026', '2026-06-30'],
  ['website due by 16 Oct 2026', '2026-10-16'],
];

const BUDGET_CASES: Array<[string, string, string]> = [
  ['the budget for this website is 25k', '25000', 'UNKNOWN'],
  ['budget is 25K', '25000', 'UNKNOWN'],
  ['budget is 25 thousand', '25000', 'UNKNOWN'],
  ['website budget is ₹25k', '25000', 'INR'],
  ['budget is 25000 rupees', '25000', 'INR'],
  ['budget is INR 50,000', '50000', 'INR'],
  ['website budget is 2 lakh', '200000', 'INR'],
  ['budget is under $5,000', '5000', 'USD'],
  ['website budget is $10k', '10000', 'USD'],
  ['budget is 12000 USD', '12000', 'USD'],
  ['website budget is €8,000', '8000', 'EUR'],
  ['budget is 6k EUR', '6000', 'EUR'],
  ['website budget is £4,500', '4500', 'GBP'],
  ['budget is 3k GBP', '3000', 'GBP'],
  ['budget is 1 million USD', '1000000', 'USD'],
  ['website budget is 15k', '15000', 'UNKNOWN'],
  ['our budget is 40000', '40000', 'UNKNOWN'],
  ['budget of $2,500', '2500', 'USD'],
  ['budget of ₹80,000', '80000', 'INR'],
  ['max budget is $7,500', '7500', 'USD'],
  ['budget is 1.5k USD', '1500', 'USD'],
  ['website budget: ₹35k', '35000', 'INR'],
  ['budget is 90 thousand', '90000', 'UNKNOWN'],
  ['budget is £12k', '12000', 'GBP'],
  ['budget is €15k', '15000', 'EUR'],
];

const NEGATION_CASES = [
  'website with no login required',
  'website. do not add a blog',
  'website without analytics',
  'website. exclude dark mode',
  'website. must not include payments',
  'website. no contact form needed',
  'website. do not include user accounts',
  "website. don't add a forum",
  'website without a newsletter',
  'website. no chat widget',
  'website. exclude video uploads',
  'website. do not support guest checkout',
  'website. no search bar required',
  'website without social sharing',
  'website. must not have ads',
  'website. no comments section',
  'website. exclude PDF export',
  'website. do not add testimonials',
  'website without multi-language support',
  'website. no admin panel',
];

const UNCERTAINTY_CASES = [
  'website. maybe around five pages',
  'website. a blog might be useful',
  'website. maybe add downloads',
  'website. possibly 6 pages',
  'website. around 10 pages',
  'website. approximately 8 pages',
  'website. could include a contact form',
  'website. might need dark mode',
  'website. probably 4 pages',
  'website. ideally launch by Christmas',
  'website. needs to launch by Christmas',
  'website. budget might be around 20k',
  'website. maybe 3 or 4 pages',
  'website. possibly add user profiles',
  'website. could use a newsletter',
  'website. around 5 pages maybe',
  'website. might add audio streaming',
  'website. probably need CMS',
  'website. ideally 5 pages',
  'website. maybe a booking calendar',
];

const CONFLICT_PAIRS: Array<[string, string]> = [
  ['website. 5 pages. 8 pages.', 'pages'],
  ['website. five pages. ten pages.', 'pages'],
  ['website. 3 pages. 6 pages.', 'pages'],
  ['website. 4-page site. 7 pages.', 'pages'],
  ['website. budget is 25k. budget is 50k.', 'budget'],
  ['website. budget is $5,000. budget is $8,000.', 'budget'],
  ['website. budget is ₹25k. budget is ₹40k.', 'budget'],
  ['website. budget is 25k. budget is $25k.', 'budget'],
  ['website. before 25/12/2026. launch on 30/12/2026.', 'deadline'],
  ['website. due 2026-05-01. due 2026-06-15.', 'deadline'],
  ['website. completed by 10 Jan 2026. completed by 20 Feb 2026.', 'deadline'],
  ['website. include a blog. do not include a blog.', 'features'],
  ['website. include login. no login is required.', 'features'],
  ['website. add dark mode. exclude dark mode.', 'features'],
  ['website. with contact form. no contact form needed.', 'features'],
  ['website. 2 pages. 9 pages.', 'pages'],
  ['website. budget is £3k. budget is £6k.', 'budget'],
  ['website. due 01/04/2026. due 15/04/2026.', 'deadline'],
  ['website. include newsletter. without a newsletter.', 'features'],
  ['website. 12 pages. 20 pages.', 'pages'],
];

describe('synthetic paraphrase suite', () => {
  it('handles >=25 deliverable variations', () => {
    expect(DELIVERABLE_CASES.length).toBeGreaterThanOrEqual(25);
    for (const src of DELIVERABLE_CASES) {
      const res = analyze(src);
      expect(res.brief.fields.find(f => f.slot === 'deliverable')?.status, src).toBe('settled');
    }
  });

  it('handles >=25 page-count variations', () => {
    expect(PAGE_CASES.length).toBeGreaterThanOrEqual(25);
    for (const [src, expected] of PAGE_CASES) {
      const res = analyze(src);
      expect(res.brief.fields.find(f => f.slot === 'pages')?.status, src).toBe('settled');
      const diag = res.diagnostics.find(d => d.slot === 'pages' && d.status === 'ok');
      expect(diag?.canonicalValue, src).toBe(expected);
    }
  });

  it('handles >=30 feature-list variations', () => {
    expect(FEATURE_CASES.length).toBeGreaterThanOrEqual(30);
    for (const src of FEATURE_CASES) {
      const res = analyze(src);
      expect(res.brief.fields.find(f => f.slot === 'features')?.status, src).toBe('settled');
    }
  });

  it('handles >=25 deadline variations', () => {
    expect(DEADLINE_CASES.length).toBeGreaterThanOrEqual(25);
    for (const [src, expected] of DEADLINE_CASES) {
      const res = analyze(src);
      expect(res.brief.fields.find(f => f.slot === 'deadline')?.status, src).toBe('settled');
      const diag = res.diagnostics.find(d => d.slot === 'deadline' && d.status === 'ok');
      expect(diag?.canonicalValue, src).toBe(expected);
    }
  });

  it('handles >=25 budget variations without inventing unknown currency', () => {
    expect(BUDGET_CASES.length).toBeGreaterThanOrEqual(25);
    for (const [src, amount, currency] of BUDGET_CASES) {
      const res = analyze(src);
      expect(res.brief.fields.find(f => f.slot === 'budget')?.status, src).toBe('settled');
      const diag = res.diagnostics.find(d => d.slot === 'budget' && d.status === 'ok');
      expect(diag?.canonicalValue, src).toBe(amount);
      expect(diag?.currency, src).toBe(currency);
    }
  });

  it('handles >=20 negation cases as negated polarity', () => {
    expect(NEGATION_CASES.length).toBeGreaterThanOrEqual(20);
    for (const src of NEGATION_CASES) {
      const res = analyze(src);
      expect(res.diagnostics.some(d => d.polarity === 'negated'), src).toBe(true);
    }
  });

  it('handles >=20 uncertainty cases without settling uncertain fields', () => {
    expect(UNCERTAINTY_CASES.length).toBeGreaterThanOrEqual(20);
    for (const src of UNCERTAINTY_CASES) {
      const res = analyze(src);
      expect(res.diagnostics.some(d => d.status === 'warning' && d.slot && d.slot !== 'deliverable'), src).toBe(true);
    }
  });

  it('detects >=20 canonical conflict pairs and keeps them unresolved', () => {
    expect(CONFLICT_PAIRS.length).toBeGreaterThanOrEqual(20);
    for (const [src, slot] of CONFLICT_PAIRS) {
      const res = analyze(src);
      expect(res.conflicts.some(c => c.slot === slot), src).toBe(true);
      expect(res.gate, src).toBe('BLOCKED');
    }
  });

  it('handles adversarial punctuation, whitespace, Unicode, and CRLF line endings', () => {
    const src = '😀  build a music player website   with 5 pages.\r\n\r\nWhich is used to save music, download music.\r\nBudget is ₹25k.';
    const res = analyze(src);
    expect(res.brief.fields.find(f => f.slot === 'deliverable')?.status).toBe('settled');
    expect(res.brief.fields.find(f => f.slot === 'pages')?.status).toBe('settled');
    expect(res.brief.fields.find(f => f.slot === 'budget')?.status).toBe('settled');
    for (const d of res.diagnostics) {
      if (d.quote) expect(src.slice(d.quote.start, d.quote.end)).toBe(d.quote.text);
    }
  });
});
