/**
 * Demo appetite guide written for this challenge from Dana's description.
 * The lists, page references, and signals below are assumptions created for the demo,
 * not confirmed Tarnfield Commercial Insurance rules.
 */
export const DEMO_GUIDE_META = {
  title: 'Demo Appetite Guide',
  edition: 'Q4 2026 demo edition',
  updated: 'December 15, 2026',
  sourceFile: 'Demo Appetite Guide (Q4 2026 demo edition).pdf',
  sourceFolder: 'Shared folders / Underwriting / Appetite Guide',
  pageCount: 22,
  note: 'Written for this demo from the structure Dana described: industries, building types, states, and referral conditions. Every list and threshold is a demo assumption, not a confirmed Tarnfield rule.',
} as const;

export const DEMO_GUIDE = {
  industries: {
    accepted: [
      'Wholesale distribution',
      'Metal fabrication and machine shops',
      'Plastic and rubber products',
      'Food and beverage manufacturing',
      'Paper and packaging converting',
      'Retail trade, non-hazardous',
      'Professional and business services',
    ],
    referred: [
      'Trucking and long-haul freight',
      'Residential construction',
      'Chemical manufacturing',
      'Oil and gas extraction',
      'Nightclubs and entertainment venues',
      'Logging and sawmills',
    ],
    ref: 'Section 1: Industries, pp. 4-5',
  },
  buildings: {
    accepted: [
      'Fire-resistive',
      'Masonry, protected',
      'Steel frame, protected',
      'Concrete tilt-up',
    ],
    referred: [
      'Wood frame above two stories',
      'Unreinforced masonry',
      'Vacant or board-up',
    ],
    ref: 'Section 2: Building types, pp. 6-8',
  },
  states: {
    accepted: [
      'Colorado',
      'Georgia',
      'Illinois',
      'Indiana',
      'Iowa',
      'Kansas',
      'Kentucky',
      'Missouri',
      'Nebraska',
      'North Carolina',
      'Ohio',
      'Oklahoma',
      'Pennsylvania',
      'South Carolina',
      'Tennessee',
      'Texas',
      'Utah',
      'Virginia',
      'Wisconsin',
    ],
    referred: ['California', 'Florida', 'Louisiana', 'New York'],
    ref: 'Section 3: States, pp. 9-11',
  },
} as const;

export const DEMO_GUIDE_RULES = {
  referralRule:
    'Any exception to the accepted industries, building types, or states is always referred to the Chief Underwriting Officer, whatever the insured value.',
  referralRuleRef: 'Section 4: Referral conditions, p. 12',
  claimsRule: 'Request five years of claims history, issued within the last 90 days. Older loss runs are stale and treated as missing until refreshed.',
  claimsRuleRef: 'Section 5: Claims history, p. 15',
  commonGaps: 'Submissions most often lack claims history or building details, and application form values often conflict with the schedule of locations and values.',
  lossSignal:
    'When five-year incurred losses exceed 4% of the total insured value, the review shows a loss flag for the assigned underwriter. The flag is a neutral signal and does not suggest a decision. Demo signal only.',
  lossSignalRef: 'Section 6: Underwriting signals, p. 18',
  readiness: [
    'The core packet is present: application form, schedule of locations and values, and a five-year claims history issued within the last 90 days.',
    'Building details needed for the property risk are present for every location.',
    'Core values are extracted and the form and schedule agree, or every difference is flagged for the broker.',
    'Every missing, stale, unclear, or conflicting item has a specific broker request.',
    'The appetite check is complete, and any exception is marked for referral.',
    'Required authority is shown from insured value, and every referral trigger is visible.',
    'The underwriter can see the information used, the preparation report, business context, and source documents.',
  ],
} as const;

export interface AuthorityTierDoc {
  level: 'underwriter' | 'senior' | 'cuo';
  title: string;
  range: string;
  detail: string;
}

export const AUTHORITY_TIERS: AuthorityTierDoc[] = [
  {
    level: 'underwriter',
    title: 'Underwriter',
    range: 'Up to $10M',
    detail: 'Quotes or declines submissions up to and including $10M insured value, when there is no appetite exception.',
  },
  {
    level: 'senior',
    title: 'Senior Underwriter',
    range: 'Above $10M to $50M',
    detail: 'Quotes or declines submissions above $10M and up to and including $50M insured value, when there is no appetite exception.',
  },
  {
    level: 'cuo',
    title: 'Chief Underwriting Officer',
    range: 'Above $50M and all appetite exceptions',
    detail: 'Final approval level above $50M insured value and for every referred appetite exception, whatever its size.',
  },
];
