// @ts-check
/**
 * The sales funnel screens (F1-F4) on the mocked API (`tests/helpers/api-mock.js`; the CRM and Outreach answers are
 * written here): closed days and the default escalation person in the sending settings, escalating a draft in Review,
 * the Escalated filter and a refused bulk approval in Approvals, the contact mode on the company card and in the list's
 * bulk change, an empty Mine falling back to All and Select all matching with its token and Retry (00015 T1, T2), a
 * hand-written mail sent outside the queue from the Inbox (F11), Log a call with its result (F15), the task list's
 * contact line and kind filter (F16) and the reason of a Skip (F18). Nothing reaches a backend; the spec asserts what
 * the screens send. Serve the CMS for the mocked API:
 * `VUE_APP_API_URL=http://api.mock.test VUE_APP_CHANNEL=sloik-pl npm run serve -- --port 8190`, then
 * `CMS_MOCK_API=1 CMS_BASE_URL=http://localhost:8190 npx playwright test tests/e2e/37-sales-funnel-mock.spec.js`.
 * Without `CMS_MOCK_API=1` it skips.
 */
const { test, expect } = require('@playwright/test');
const { installApiMock } = require('../helpers/api-mock');
const en = require('../../src/i18n/locales/en.json');

test.skip(!process.env.CMS_MOCK_API, 'needs a CMS built for the mocked API (CMS_MOCK_API=1, see the header)');

const CH = 'sloik-pl';
const COMM = `/api/communicator/v2/admin/${CH}`;
const LEADS = `/api/leads/v2/admin/${CH}`;
const at = (path) => new RegExp(`^GET ${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\?.*)?$`);
const list = (results) => ({ count: results.length, next: null, previous: null, results });

const TARGETS = { results: [{ id: 1, username: 'admin', name: '' }, { id: 7, username: 'anna', name: 'Anna Mid' }], default_id: 7 };
const ESCALATION = { id: 2, escalated_by_id: 1, escalated_by: 'admin', escalated_to_id: 7, escalated_to: 'Anna Mid', note: 'Is this tone right?', created_at: '2026-12-08T10:00:00Z' };
const DRAFT = {
  id: 41,
  status: 'review_required',
  subject: 'Audit of your shop',
  body_text: 'Hello Anna,\n\nwe looked at your shop.',
  created_at: '2026-12-08T09:00:00Z',
  thread: { id: 3, subject_ref: 'leads.Company:7', recipient_email: 'anna@example-shop-1.test', recipient_name: 'Anna' },
  render_context: { company_name: 'Example Shop 1' },
  escalation: null,
};
const POLICY = {
  timezone: 'Europe/Warsaw',
  country: 'PL',
  business_days_only: true,
  spread: true,
  daily_cap: 20,
  sent_today: 0,
  windows: [{ start_time: '09:00:00', end_time: '15:00:00' }],
  closed_periods: [{ id: 3, start_date: '2026-12-24', end_date: '2026-12-26', label: 'Christmas' }],
};
const CHANNEL = { mode: 'sandbox', sandbox_mailbox: 'sandbox@greenmail.test', escalation_target_id: null, escalation_target: '' };
const approval = (id, extra = {}) => ({
  id,
  channel: CH,
  thread_id: id,
  subject_ref: 'leads.Company:7',
  subject_label: 'Example Shop 1',
  recipient_email: `r${id}@example-shop-1.test`,
  recipient_name: '',
  template_key: 'intro',
  subject: `Offer ${id}`,
  body_preview: 'Hello',
  created_at: '2026-12-08T09:00:00Z',
  age_hours: 3,
  blocker: null,
  escalation: null,
  ...extra,
});
const APPROVALS = { ...list([approval(1), approval(2, { escalation: ESCALATION })]), counts: { total: 2, by_channel: { [CH]: 2 }, by_mailbox: {} } };
const company = (id, extra = {}) => ({
  id,
  name: `Example Shop ${id}`,
  domain: `example-shop-${id}.test`,
  stage: { key: 'new', label: 'New', kind: 'open' },
  owner: null,
  lead_type: 'UNKNOWN',
  attributes: {},
  contacts: [],
  activities: [],
  do_not_contact: false,
  contact_mode: 'personal',
  contact_mode_changed_at: null,
  phone: '',
  ...extra,
});
const TOKEN = 'selection-token-mock';
const TASK = {
  id: 31,
  subject_ref: 'leads.Company:7',
  subject_label: 'Example Shop 7',
  contact_ref: 'leads.Contact:3',
  contact_name: 'Anna Nowak',
  contact_phone: '+48 600 100 200',
  kind: 'phone',
  title: 'Call',
  note: '',
  due_at: '2026-12-08T15:00:00Z',
  owner: { id: 1, username: 'admin', name: '' },
  status: 'open',
  outcome: '',
  result: '',
  follows_id: null,
};
// F11: a hand-written mail waiting for the send window
const CONVERSATION = {
  id: 3,
  subject_ref: 'leads.Company:7',
  recipient_name: 'Anna',
  recipient_email: 'anna@example-shop-7.test',
  status: 'open',
  activity_at: '2026-12-08T09:00:00Z',
  subject: 'Our offer',
  last_text: 'Hello Anna',
  draft: null,
  waiting: { id: 77, status: 'approved', scheduled_at: null, next_slot: '2026-12-09T08:00:00Z', composed: true, created_by_id: 1, forced_at: null },
  replied: false,
  thread_count: 1,
};
const FIELDS = { results: [{ name: 'stage', kind: 'select', label: 'Stage', options: [] }, { name: 'contact_mode', kind: 'select', label: 'Contact mode', options: [] }] };

const OVERRIDES = [
  [at(`${COMM}/review/escalation-targets/`), TARGETS],
  [at(`${COMM}/review/41/`), DRAFT],
  [at(`${COMM}/review/42/`), { ...DRAFT, id: 42, escalation: ESCALATION }],
  [at(`${COMM}/review/`), (url) => list(url.searchParams.get('escalated') === 'me' ? [{ id: 42 }] : [{ id: 41 }])],
  [at('/api/communicator/v2/admin/approvals/'), APPROVALS],
  [at(`${COMM}/policy/`), POLICY],
  // the other cards of the sending settings, empty: a 404 there surfaced as the dev server's error overlay
  [at(`${COMM}/footers/`), list([])],
  [at(`${COMM}/templates/`), list([])],
  [at(`${COMM}/mailboxes/`), list([])],
  [at(`${COMM}/messages/`), list([])],
  [at(`${COMM}/channel/`), CHANNEL],
  [at(`${LEADS}/fields/`), FIELDS],
  [at(`${LEADS}/companies/7/`), company(7, { contacts: [{ id: 3, first_name: 'Anna', last_name: 'Nowak', email: 'anna@example-shop-7.test', phone: '+48 600 100 200', is_primary: true }] })],
  // 00015 T1: nothing is mine, so an unchosen Mine falls back to All; 45 companies match, 2 on the page (T2)
  [at(`${LEADS}/companies/`), (url) => (url.searchParams.get('owner') === 'me' ? list([]) : { ...list([company(7, { phone: '+48 600 100 200', contact_mode: 'ai' }), company(8)]), count: 45, selection_token: url.searchParams.get('selection_token') ? TOKEN : undefined })],
  // F15 / F16: one open phone task of company 7 (todo 0.2.0 rows carry `result` and the contact)
  [at(`/api/todo/v2/admin/${CH}/tasks/`), (url) => list(url.searchParams.get('status') === 'cancelled' ? [] : [TASK])],
  // F18: the communicator's reasons
  [at(`${COMM}/review/reject-reasons/`), { results: [{ code: 'not_a_fit', label: 'Not a fit', requires_note: false }, { code: 'other', label: 'Other', requires_note: true }] }],
  [at(`${COMM}/conversations/`), { ...list([CONVERSATION]), counts: { all: 1, draft: 0, waiting: 1, replied: 0 } }],
  // F12: the next anonymisation run, nine days ahead of the fixed clock
  [at(`${LEADS}/retention/next-batch/`), { date: '2026-12-17', cadence: 'monthly', retention_days: 730, contacts: 12, companies: 5 }],
  [at(`${LEADS}/stages/`), list([{ id: 1, key: 'new', label: 'New', kind: 'open', order: 0 }])],
];
const WRITES = [
  [/^POST .*\/review\/41\/escalate\/$/, { ...DRAFT, escalation: ESCALATION }],
  [/^POST .*\/policy\/closed-periods\/$/, { id: 9, start_date: '2027-01-02', end_date: '2027-01-03', label: 'Inventory' }],
  [/^POST .*\/approvals\/bulk\/$/, { done: [1], failed: { 2: 'escalated' } }],
  [/^PATCH .*\/companies\/7\/$/, company(7, { contact_mode: 'ai' })],
  [/^POST .*\/companies\/bulk-contact-mode\/$/, { updated: 2 }],
  [/^POST .*\/companies\/assign\/$/, { updated: 42, skipped: 2, failed: [8] }],
  [/^POST .*\/todo\/v2\/admin\/[^/]+\/tasks\/$/, { ...TASK, id: 32, status: 'done', result: 'not_answered' }],
  [/^POST .*\/messages\/77\/send-now\/$/, { id: 77, status: 'approved', forced_at: '2026-12-08T10:00:00Z' }],
  [/^PATCH .*\/channel\/$/, { ...CHANNEL, escalation_target_id: 7, escalation_target: 'Anna Mid' }],
];

let mock;

async function signIn(page) {
  await page.clock.setFixedTime(new Date('2026-12-08T10:00:00')); // the calendars open on December 2026
  await page.addInitScript(() => {
    localStorage.setItem('cms_lang', 'EN');
    localStorage.setItem('leads:lastSelectedChannel', 'sloik-pl');
  });
  mock = await installApiMock(page, {
    cmsOrigin: new URL(test.info().project.use.baseURL || 'http://localhost:8080').origin,
    overrides: OVERRIDES,
    writes: WRITES,
  });
  await page.goto('/');
  await page.fill('input[name="username"], input[type="text"]', 'admin');
  await page.fill('input[type="password"]', 'x');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.page-layout', { timeout: 15000 });
}

// A day of the month the open calendar shows, picked the way a user does.
async function pickDay(page, trigger, day) {
  await trigger.click();
  const calendar = page.locator('.flatpickr-calendar').filter({ visible: true });
  await calendar.locator('.flatpickr-day:not(.prevMonthDay):not(.nextMonthDay)').getByText(String(day), { exact: true }).click();
}

const sent = (method, path) => mock.calls.filter((call) => call.method === method && call.path.endsWith(path));

test.describe('Sales funnel screens (mocked API)', () => {
  test.beforeEach(async ({ page }) => signIn(page));

  test('sending settings: a closed period is added and saved next to the windows', async ({ page }) => {
    await page.goto('/outreach/settings/sending');
    const section = page.getByTestId('policy-closed');
    await expect(section.getByTestId('policy-closed-note')).toHaveText(en.communicator.policy.closed_note);
    await expect(section.getByTestId('policy-closed-period')).toHaveCount(1);
    await section.getByTestId('policy-closed-add').click();
    const row = section.getByTestId('policy-closed-period').nth(1);
    await pickDay(page, row.getByTestId('policy-closed-start'), 28);
    await pickDay(page, row.getByTestId('policy-closed-end'), 30);
    await row.getByTestId('policy-closed-label').locator('input').fill('Inventory');
    await page.getByTestId('settings-save').click();
    await expect.poll(() => sent('POST', '/policy/closed-periods/').length).toBe(1);
    expect(sent('POST', '/policy/closed-periods/')[0].body).toEqual({ start_date: '2026-12-28', end_date: '2026-12-30', label: 'Inventory' });
  });

  test('sending settings: the default escalation person is picked and saved', async ({ page }) => {
    await page.goto('/outreach/settings/sending');
    await page.getByTestId('escalation-target').click();
    await page.getByRole('option', { name: 'Anna Mid', exact: true }).click();
    await page.getByTestId('settings-save').click();
    await expect.poll(() => sent('PATCH', '/channel/').map((call) => call.body)).toEqual([{ escalation_target_id: 7 }]);
  });

  test('review: Escalate asks for a person and a note, then the draft leaves the queue', async ({ page }) => {
    await page.goto('/outreach/inbox/41');
    await page.getByTestId('review-escalate').click();
    await expect(page.getByTestId('escalate-target')).toContainText('Anna Mid'); // the channel default, preselected
    await page.getByTestId('escalate-submit').click();
    await expect(page.getByText(en.leads.form.give.note)).toBeVisible(); // the note is required
    await page.getByTestId('escalate-note').locator('textarea').fill('Is this tone right?');
    await page.getByTestId('escalate-submit').click();
    await expect.poll(() => sent('POST', '/review/41/escalate/').map((call) => call.body)).toEqual([{ to_user_id: 7, note: 'Is this tone right?' }]);
    await expect(page.getByTestId('review-confirmation')).toHaveText(en.leads.escalation.done.replace('{name}', 'Anna Mid'));
    await expect(page.getByTestId('review-empty')).toBeVisible();
  });

  test('review: an escalated draft says who asked whom, with the note', async ({ page }) => {
    await page.goto('/outreach/inbox/42?escalated=me');
    const note = page.getByTestId('escalation-note');
    await expect(note.getByTestId('escalation-line')).toContainText('Escalated by admin to Anna Mid');
    await expect(note.getByTestId('escalation-text')).toHaveText('Is this tone right?');
  });

  test('approvals: the Escalated filter, the badge, and a refused bulk approval in words', async ({ page }) => {
    await page.goto('/outreach/approvals');
    await expect(page.getByTestId('approval-escalated')).toHaveCount(1);
    const filtered = page.waitForRequest(/\/approvals\/\?.*escalated=me/);
    await page.getByTestId('approvals-escalated').click();
    await page.getByRole('option', { name: en.leads.escalation.filter_me, exact: true }).click();
    await filtered;
    await page.getByRole('checkbox', { name: 'Select all' }).check();
    await page.getByTestId('approvals-approve').click();
    await page.getByTestId('approvals-approve-confirm').click();
    await expect(page.getByTestId('approval-refused')).toHaveText(en.leads.escalation.refused_bulk);
  });

  test('company card: a new contact mode is confirmed with its effect, then saved', async ({ page }) => {
    await page.goto('/crm/companies/7');
    await page.getByTestId('company-contact-mode').click();
    // the option names the mode with a line on what it means under it
    await page.getByRole('option').filter({ hasText: en.leads.contact_mode.ai_hint }).click();
    await expect(page.getByText(en.leads.contact_mode.effect_to_ai)).toBeVisible();
    expect(sent('PATCH', '/companies/7/')).toEqual([]);
    await page.getByTestId('company-contact-mode-confirm').click();
    await expect.poll(() => sent('PATCH', '/companies/7/').map((call) => call.body)).toEqual([{ contact_mode: 'ai' }]);
  });

  test('companies: the mode and phone columns, and the bulk mode change', async ({ page }) => {
    await page.goto('/crm/companies?owner=all');
    await expect(page.getByTestId('company-mode').first()).toHaveText(en.leads.contact_mode.ai);
    await expect(page.getByTestId('phone-number-value')).toHaveText('+48 600 100 200');
    await page.getByRole('checkbox', { name: 'Select all' }).check();
    await page.getByRole('combobox', { name: en.leads.contact_mode.bulk }).click();
    await page.getByRole('option', { name: en.leads.contact_mode.phone, exact: true }).click();
    await page.getByTestId('companies-mode-confirm').click();
    await expect.poll(() => sent('POST', '/companies/bulk-contact-mode/').map((call) => call.body)).toEqual([{ company_ids: [7, 8], contact_mode: 'phone' }]);
  });

  test('companies: an empty Mine opens on All; Select all matching assigns by the filter', async ({ page }) => {
    await page.goto('/crm/companies');
    await expect(page.getByTestId('owner-fallback')).toHaveText(en.leads.owner_fallback);
    await expect(page.getByTestId('retention-notice')).toContainText('the contacts of 5 companies will be anonymised (contacts: 12)');
    await page.getByRole('checkbox', { name: 'Select all' }).check();
    await page.getByTestId('bulk-select-all-matching').click();
    await expect(page.getByTestId('bulk-all-matching')).toBeVisible();
    await page.getByRole('combobox', { name: en.leads.companies.assign }).click();
    await page.getByRole('option', { name: en.leads.companies.unassigned, exact: true }).click();
    await expect.poll(() => sent('POST', '/companies/assign/').map((call) => call.body)).toEqual([{ filter: {}, expected_count: 45, expected_token: TOKEN, owner_id: null }]);
    await expect(page.getByText(en.leads.companies.bulk_skipped.replace('{count}', '2'), { exact: false })).toBeVisible();
    // one company could not be changed: Retry sends just that one, by id
    await page.getByTestId('companies-bulk-retry').click();
    await expect.poll(() => sent('POST', '/companies/assign/').at(-1)?.body).toEqual({ company_ids: [8], owner_id: null });
  });

  test('company card: Log a call needs its result, then closes the call in one request', async ({ page }) => {
    await page.goto('/crm/companies/7?tab=tasks');
    await expect(page.getByTestId('task-contact').first()).toHaveText('Anna Nowak');
    await page.getByTestId('company-log-call').click();
    await page.getByTestId('task-submit').click();
    await expect(page.getByText(en.leads.call_result.required)).toBeVisible();
    await page.getByRole('radio', { name: en.leads.call_result.not_answered }).check();
    await page.getByTestId('task-submit').click();
    await expect.poll(() => sent('POST', '/tasks/').map((call) => call.body.done)).toEqual([{ outcome: '', result: 'not_answered', next_attempt_at: null }]);
    expect(sent('POST', '/tasks/')[0].body).toMatchObject({ kind: 'phone', contact_ref: 'leads.Contact:3' });
  });

  test('tasks: a call shows whom and the number; the kind filter asks phone tasks', async ({ page }) => {
    await page.goto('/crm/today?chip=upcoming');
    const row = page.getByTestId('task-row').first();
    await expect(row.getByTestId('task-contact')).toHaveText('Anna Nowak');
    await expect(row.getByTestId('phone-number-value')).toHaveText('+48 600 100 200');
    const asked = page.waitForRequest(/\/todo\/v2\/admin\/[^/]+\/tasks\/\?.*kind=phone/);
    await page.getByTestId('today-kind').click();
    await page.getByRole('option', { name: en.leads.task_kind.phone, exact: true }).click();
    await asked;
  });

  test('review: Skip asks why; Other needs a note, and the reason goes with the skip', async ({ page }) => {
    await page.goto('/outreach/inbox/41');
    await page.getByTestId('review-skip').click();
    await page.getByRole('radio', { name: en.leads.reject_reason.other }).check();
    await page.getByTestId('reject-reason-confirm').click();
    await expect(page.getByText(en.leads.reject_reason.note_required)).toBeVisible();
    await page.getByTestId('reject-reason-note').locator('textarea').fill('Sent twice');
    await page.getByTestId('reject-reason-confirm').click();
    await expect.poll(() => sent('POST', '/review/41/skip/').map((call) => call.body), { timeout: 10000 }).toEqual([{ reason: 'other', note: 'Sent twice' }]);
  });

  test('inbox: a waiting hand-written mail is sent outside the queue after a confirmation', async ({ page }) => {
    await page.goto('/outreach/inbox');
    await page.getByTestId('force-send').click();
    await expect(page.getByText(en.leads.force.message)).toBeVisible();
    await page.getByTestId('force-send-confirm').click();
    await expect.poll(() => sent('POST', '/messages/77/send-now/').map((call) => call.body)).toEqual([{ force: true }]);
  });
});
