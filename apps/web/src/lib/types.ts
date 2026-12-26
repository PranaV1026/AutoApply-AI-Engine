export type FeedbackEntry = {
  id: string;
  category: string;
  rating: number;
  comment: string;
  minutes?: number;
  severity?: string;
  route?: string;
  status: string;
  created_at: string;
};
export type Fields = Record<string, string>;
export type Analysis = {
  score: number | null;
  matched: string[];
  missing: string[];
  optional: string[];
  relevant: string[];
  advice: string;
  example?: boolean;
  parts: Record<string, number | null>;
};
export type Job = {
  id: string;
  created_at: string;
  stale?: boolean;
  last_seen?: string;
  data: {
    title: string;
    company: string;
    description: string;
    location: string;
    mode?: string;
    salary?: number;
    years?: number;
    skills?: string[];
    source: string;
    type?: string;
    url?: string;
    question?: string;
  };
  analysis: Analysis | null;
  saved: boolean;
  ignored: boolean;
};
export type Doc = {
  id: string;
  kind: 'resume' | 'letter';
  title: string;
  body: string;
  template: string;
  job?: string;
  revisions: number;
  updated_at: string;
  created_at: string;
};
export type Item = {
  id: string;
  job: string;
  batch: string;
  resume?: string;
  letter?: string;
  status: string;
  stage: string;
  notes: string;
  answers: string;
  archived: boolean;
  method: string;
  created_at: string;
  updated_at: string;
  error: string | null;
  submitted_at?: string;
  manual_at?: string;
  receipt?: string;
  active: boolean;
};
export type Interview = { id: string; job?: string; data: Fields; starts_at: string };
export type Automation = {
  enabled: boolean;
  frequency: string;
  prepare: boolean;
  analyze: boolean;
  maximum: number;
  source: string;
};
export type State = {
  user: {
    id: string;
    analytics_consent: boolean;
    profile: Fields;
    preferences: Fields;
    plan: string;
    role: string;
    step: number;
    demo: boolean;
    disabled?: boolean;
    email: string;
    google: boolean;
    automation: Partial<Automation>;
    next_run: string | null;
    last_run: string | null;
  };
  jobs: Job[];
  documents: Doc[];
  items: Item[];
  batches: { id: string; paused: boolean; created_at: string }[];
  interviews: Interview[];
  events: {
    id: string;
    kind: string;
    message: string;
    seen: boolean;
    created_at: string;
    item?: string;
  }[];
  usage: { kind: string; amount: number }[];
  sources: string[];
  follows: string[];
  boards: { name: string; company: string; type?: string; link: string }[];
  mail: {
    id: string;
    key: string;
    subject: string;
    sender: string;
    received: string;
    kind: string;
    item: string | null;
    follow_up: string | null;
  }[];
  gmailClient: string;
  online: boolean;
  paused: boolean;
  localDrafts: boolean;
  feedback: FeedbackEntry[];
  connectors: { name: string; action: string; status: string }[];
  searches: { id: string; query: string; filters: Fields }[];
  contacts: { id: string; email: string; company: string; source: string; suppressed: boolean }[];
  outreach: {
    id: string;
    contact: string;
    job: string;
    kind: string;
    document?: string;
    due_at?: string;
    body: string;
  }[];
  assistance: { id: string; topic: string; question: string; answer: string; created_at: string }[];
  limit: number;
  version?: string;
  flags?: Record<string, boolean>;
  entitlements: { frequent: boolean; draftsPerRun: number };
};
export const templates = ['Classic ATS', 'Modern Professional', 'Minimal Technical'];
export const tones = ['Professional', 'Friendly', 'Formal', 'Concise'];
export function when(t?: string | null) {
  return t
    ? new Date(t).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '—';
}
export const day = (t: string) =>
  new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const ago = (t: string) => {
  const h = Math.max(0, (Date.now() - Date.parse(t)) / 3600000);
  return h < 1 ? 'Just now' : h < 24 ? Math.floor(h) + 'h ago' : Math.floor(h / 24) + 'd ago';
};
export const prospects = (s: State) =>
  s.jobs
    .filter(
      (j) => !j.ignored && !j.stale && !s.items.some((i) => i.job === j.id && i.status !== 'Cancelled'),
    )
    .sort((a, b) => (b.analysis?.score ?? -1) - (a.analysis?.score ?? -1));
export const jobOf = (s: State, i: Item) => s.jobs.find((j) => j.id === i.job)!;
export const pending = (s: State) => s.items.filter((i) => i.status === 'Pending Review');
export const sent = (i: Item) => !!i.submitted_at || !!i.manual_at || i.status === 'Submitted manually';
export const matches = (j: Job, q: string) =>
  [j.data.title, j.data.company, j.data.location, j.data.mode, j.data.skills?.join(' ')]
    .join(' ')
    .toLowerCase()
    .includes(q.toLowerCase().trim());
