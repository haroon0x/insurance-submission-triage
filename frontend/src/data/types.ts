import type {
  AuthorityLevel,
  DecisionType,
  Readiness,
  RoleId,
  SubmissionStatus,
} from '../lib/authority';

export interface Broker {
  name: string;
  firm: string;
  email: string;
  phone: string;
}

export type DocumentKind = 'application' | 'schedule' | 'claims' | 'cover';
export type DocumentFormat = 'PDF' | 'Excel' | 'Scan' | 'Email';
export type DocumentParseStatus = 'parsed' | 'parsed_scan' | 'missing' | 'stale';

export interface DocumentSource {
  connector: string;
  messageId: string;
  subject: string;
  attachmentIndex: number | null;
  attachmentCount: number;
}

export interface SubmissionDocument {
  id: string;
  kind: DocumentKind;
  kindLabel: string;
  name: string | null;
  format: DocumentFormat;
  pageCount: number | null;
  sizeLabel: string | null;
  receivedAt: string;
  parseStatus: DocumentParseStatus;
  statusNote: string;
  source: DocumentSource;
}

export interface BuildingDetails {
  construction: string | null;
  stories: number | null;
  yearBuilt: number | null;
  sprinklered: boolean | null;
  areaSqFt: number | null;
  roofAgeYears: number | null;
}

export interface LocationValues {
  building: number;
  contents: number;
  businessIncome: number;
  total: number;
}

export interface LocationRecord {
  id: string;
  label: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  occupancy: string;
  building: BuildingDetails;
  values: LocationValues;
}

export interface ClaimRecord {
  id: string;
  dateOfLoss: string;
  cause: string;
  status: 'closed' | 'open';
  totalIncurred: number;
}

export interface ClaimsSummary {
  status: 'current' | 'stale' | 'missing';
  issueDate: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  yearsProvided: number | null;
  ageDays: number | null;
  claimCount: number | null;
  openClaims: number | null;
  totalIncurred: number | null;
  note: string;
  items: ClaimRecord[];
}

export interface ExtractedOverview {
  legalName: string;
  industry: string;
  entityType: string;
  yearFounded: number;
  annualRevenue: number;
  employees: number;
  operations: string;
  locations: LocationRecord[];
  valueSource: string;
  claims: ClaimsSummary;
}

export interface SourceRef {
  documentId?: string;
  label: string;
  locator: string;
}

export interface MissingItem {
  id: string;
  kind: 'missing' | 'stale';
  title: string;
  detail: string;
  sources: SourceRef[];
  brokerQuestion: string;
}

export interface ConflictSide {
  label: string;
  value: string;
  source: SourceRef;
}

export interface ConflictItem {
  id: string;
  field: string;
  form: ConflictSide;
  schedule: ConflictSide;
  difference: string;
  note: string;
  brokerQuestion: string;
}

export type AppetiteDimension = 'Industry' | 'Building' | 'State';
export type AppetiteStatus = 'within' | 'exception' | 'unclear';

export interface AppetiteFinding {
  id: string;
  dimension: AppetiteDimension;
  subject: string;
  status: AppetiteStatus;
  finding: string;
  guideRef: SourceRef;
}

export type ReportBlock =
  | { id: string; type: 'summary'; body: string }
  | { id: string; type: 'extracted_facts' }
  | { id: string; type: 'business_context' }
  | { id: string; type: 'appetite' }
  | { id: string; type: 'conflicts' }
  | { id: string; type: 'open_items' };

export type ReportBlockType = ReportBlock['type'];

export interface PreparationReport {
  preparedAt: string;
  blocks: ReportBlock[];
}

export type ResearchStatus = 'verified_findings' | 'no_verified_match' | 'not_run' | 'unavailable';

export interface ResearchQuery {
  id: string;
  query: string;
  note: string;
}

export interface ResearchFinding {
  id: string;
  title: string;
  url: string;
  siteName: string;
  accessedAt: string;
  summary: string;
  matchedOn: string[];
  /** Set when the public source and the application disagree. Names both sides. */
  conflictNote?: string;
}

export interface RejectedMatch {
  id: string;
  queryId: string;
  title: string;
  url: string;
  siteName: string;
  reason: string;
}

/**
 * Live web research about the business. Kept separate from submission facts.
 * A finding is only accepted when it matches the business name and a location anchor.
 */
export interface BusinessResearch {
  status: ResearchStatus;
  searchedAt: string;
  provider: string;
  summary: string;
  queries: ResearchQuery[];
  findings: ResearchFinding[];
  rejected: RejectedMatch[];
}

export interface AuditDecision {
  decision: DecisionType;
  reason: string;
  authorityCheck: string;
  routedTo?: string;
  version: number;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  actorRole: string;
  type: 'intake' | 'preparation' | 'research' | 'report' | 'clarification' | 'decision';
  title: string;
  detail: string;
  infoUsed?: string[];
  researchLog?: string[];
  decision?: AuditDecision;
}

export interface Submission {
  id: string;
  inboxMessageId: string;
  subject: string;
  businessName: string;
  broker: Broker;
  industry: string;
  city: string;
  state: string;
  stateName: string;
  receivedAt: string;
  /** Seed workflow status. Recorded decisions move the effective status forward. */
  status: Exclude<SubmissionStatus, 'decided' | 'awaiting_authority'>;
  readiness: Readiness;
  /** Value used for authority routing. For disputed values this is the higher figure. */
  insuredValue: number;
  disputedFormValue?: number;
  locationCount: number;
  headline: string;
  documents: SubmissionDocument[];
  overview: ExtractedOverview;
  missingItems: MissingItem[];
  conflicts: ConflictItem[];
  appetite: AppetiteFinding[];
  report: PreparationReport;
  research: BusinessResearch;
  audit: AuditEntry[];
}

export interface DecisionRecord {
  id: string;
  submissionId: string;
  version: number;
  decision: DecisionType;
  reason: string;
  at: string;
  actorId: RoleId;
  actorName: string;
  actorTitle: string;
  valueAuthority: AuthorityLevel;
  requiredAuthority: AuthorityLevel;
  authorityCheck: string;
  routedTo: AuthorityLevel | null;
  routedToName: string | null;
  readinessAtDecision: Readiness;
  openItemsAtDecision: number;
  infoUsed: string[];
}

export interface ClarificationItem {
  id: string;
  label: string;
  request: string;
  origin: 'missing' | 'stale' | 'conflict';
}

export interface ClarificationDraft {
  to: string;
  toName: string;
  subject: string;
  body: string;
  items: ClarificationItem[];
}
