import { communicatorApi } from "./client";
import { useLeadsChannelStore } from "@/stores/leadsChannel";

// django-communicator admin API v2 — review queue, threads, replies (plan 13).
// `channel` names another channel than the active one (an Approvals row of another channel).
const base = (channel) =>
  `/api/communicator/v2/admin/${channel || useLeadsChannelStore().activeChannelIdx}`;

// params (sales funnel F4): { escalated } — none (default: drafts nobody escalated), only, me, all
export const GET_ReviewNext = (params) => communicatorApi.get(`${base()}/review/next/`, params ? { params } : undefined);

// params: { status, escalated, page, page_size }
export const GET_ReviewList = (params) =>
  communicatorApi.get(`${base()}/review/`, { params });

// A draft of the review queue by id, in whatever status it is now (one request); null when it is not on this channel (404).
export const GET_ReviewMessage = async (id) => {
  try {
    const { data } = await communicatorApi.get(`${base()}/review/${id}/`);
    return data;
  } catch (err) {
    if ((err?.httpStatus ?? err?.response?.status) === 404) return null;
    throw err;
  }
};

export const POST_ReviewAccept = (id) =>
  communicatorApi.post(`${base()}/review/${id}/accept/`, {});

export const POST_ReviewRewrite = (id, { notes }) =>
  communicatorApi.post(`${base()}/review/${id}/rewrite/`, { notes });

export const POST_ReviewEdit = (id, { subject, body_text }) =>
  communicatorApi.post(`${base()}/review/${id}/edit/`, { subject, body_text });

// Sales funnel F18: why a draft is skipped, `{ reason, note }` (a code of `GET_RejectReasons`; `other` needs the note,
// 400 without it). An older communicator takes the empty body; a newer one keeps free text as `other` + note.
const rejectBody = ({ reason = "", note = "" } = {}) => ({ ...(reason ? { reason } : {}), ...(note ? { note } : {}) });

export const POST_ReviewSkip = (id, choice) => communicatorApi.post(`${base()}/review/${id}/skip/`, rejectBody(choice));

export const POST_ReviewSkipCompany = (id, choice) =>
  communicatorApi.post(`${base()}/review/${id}/skip-company/`, rejectBody(choice));

// F18 → { results: [{ code, label, requires_note }] } in display order (area communicator.review).
export const GET_RejectReasons = () => communicatorApi.get(`${base()}/review/reject-reasons/`);

// Sales funnel F4: hand a draft in review to another reviewer with a note; `to_user_id` null = the channel default.
// 200 = the draft with its `escalation`; 400 `to_user_id` (no default, cannot review, the caller); 409 ALREADY_REVIEWED.
export const POST_ReviewEscalate = (id, { to_user_id = null, note }, channel) =>
  communicatorApi.post(`${base(channel)}/review/${id}/escalate/`, { to_user_id, note });

// Who a draft can be escalated to: { results: [{ id, username, name }], default_id } (at most 50, by name).
export const GET_EscalationTargets = (search = "", channel) =>
  communicatorApi.get(`${base(channel)}/review/escalation-targets/`, { params: search ? { search } : {} });

// params: { subject_ref, page, page_size } — newest first
export const GET_Threads = (params) => communicatorApi.get(`${base()}/threads/`, { params });

// The Inbox: one row per conversation (subject_ref) = its newest thread, state from any of its threads.
// params: { state, page, page_size } — latest activity first; `counts` per state come with every page
export const GET_Conversations = (params) => communicatorApi.get(`${base()}/conversations/`, { params });

export const GET_Thread = (id) => communicatorApi.get(`${base()}/threads/${id}/`);

// One thread with its timeline and its suspected opt-out replies (confirmed or not).
export const GET_ThreadWithOptouts = async (id) => {
  const [detail, replies] = await Promise.all([GET_Thread(id), GET_Replies({ thread: id, kind: "suspected_optout" })]);
  return { ...detail.data, optouts: replies.data.results || [] };
};

// Approved and scheduled messages — the mails waiting for the send beat. The outbox endpoint is the one source
// of the slot: it adds `next_slot`, the earliest moment the send policy allows, so no two screens disagree.
export const GET_WaitingMessages = async () => {
  const lists = await Promise.all(["approved", "scheduled"].map((status) => GET_Messages({ status, page_size: 100 })));
  return lists.flatMap(({ data }) => data.results || []);
};

export const GET_Replies = (params) =>
  communicatorApi.get(`${base()}/replies/`, { params });

export const POST_ConfirmOptout = (replyId) =>
  communicatorApi.post(`${base()}/replies/${replyId}/confirm-optout/`, {});

// Not an opt-out after all: the reply becomes a plain reply (the sequence stays paused).
export const POST_DismissOptout = (replyId) =>
  communicatorApi.post(`${base()}/replies/${replyId}/dismiss-optout/`, {});

// Plan 14 — templates, sequences, send settings.
export const GET_Templates = () => communicatorApi.get(`${base()}/templates/`);

export const GET_Template = (id) => communicatorApi.get(`${base()}/templates/${id}/`);

export const PUT_Template = (id, body) => communicatorApi.put(`${base()}/templates/${id}/`, body);

export const GET_TemplateVersions = (id) => communicatorApi.get(`${base()}/templates/${id}/versions/`);

// `version` (sales funnel F9): unsaved fields { subject?, body?, json_schema?, model? } drafted on instead of the current
// version (`json_schema: null` clears it); left out = the saved version, the body an older communicator accepts.
export const POST_TestGenerate = (id, context, version) =>
  communicatorApi.post(`${base()}/templates/${id}/test-generate/`, { context, ...(version && { version }) });

// Sales funnel F5 — results per template version: params { date_from, date_to } (inclusive days, server time zone).
// `{ date_from, date_to, results: [{ template_id, template_key, language, audience, version_id, version_number, counts }],
// total }`; sent by send day, replies by the send day of the answered mail, rejects by review day. 400 on bad dates.
export const GET_TemplateResults = (id, params) => communicatorApi.get(`${base()}/templates/${id}/results/`, { params });

export const GET_Results = (params) => communicatorApi.get(`${base()}/results/`, { params });

// Sales funnel F10 — today's draft quota (`communicator.review`): { cap, open_day, percent, quota, used, remaining }
// | null. The percent is the channel's `draft_quota_percent` (0–500, default 125), written by PATCH_ChannelDraftQuota.
export const GET_DraftQuota = () => communicatorApi.get(`${base()}/drafts/quota/`);

export const PATCH_ChannelDraftQuota = (percent) => communicatorApi.patch(`${base()}/channel/`, { draft_quota_percent: percent });

export const GET_Models = () => communicatorApi.get(`${base()}/models/`);

export const GET_Sequences = () => communicatorApi.get(`${base()}/sequences/`);

export const POST_Sequence = (body) => communicatorApi.post(`${base()}/sequences/`, body);

export const GET_SequenceTexts = (id) => communicatorApi.get(`${base()}/sequences/${id}/texts/`);

export const POST_SequenceText = (id, body) => communicatorApi.post(`${base()}/sequences/${id}/texts/`, body);

// UX-005: a text edits in place (future follow-ups only); DELETE of a used text deactivates it (200) instead of 204.
export const PATCH_SequenceText = (id, textId, body) =>
  communicatorApi.patch(`${base()}/sequences/${id}/texts/${textId}/`, body);

export const DELETE_SequenceText = (id, textId) => communicatorApi.delete(`${base()}/sequences/${id}/texts/${textId}/`);

export const GET_Policy = () => communicatorApi.get(`${base()}/policy/`);

export const PUT_Policy = (body) => communicatorApi.put(`${base()}/policy/`, body);

export const GET_Channel = () => communicatorApi.get(`${base()}/channel/`);

// Never sends live_enabled: that flag is Grappelli-only. `escalation_target_id` (F4): the default person drafts are
// escalated to (null clears it); a key left out is kept.
export const PATCH_Channel = ({ mode, sandbox_mailbox, escalation_target_id }) =>
  communicatorApi.patch(`${base()}/channel/`, { mode, sandbox_mailbox, escalation_target_id });

// Sales funnel F2 — closed days of the send policy (both ends inclusive, channel calendar): { start_date, end_date,
// label }. The list is `{ results }` by start date; PUT replaces a period, DELETE answers 204; 404 without a policy.
export const GET_ClosedPeriods = () => communicatorApi.get(`${base()}/policy/closed-periods/`);

export const POST_ClosedPeriod = (body) => communicatorApi.post(`${base()}/policy/closed-periods/`, body);

export const PUT_ClosedPeriod = (id, body) => communicatorApi.put(`${base()}/policy/closed-periods/${id}/`, body);

export const DELETE_ClosedPeriod = (id) => communicatorApi.delete(`${base()}/policy/closed-periods/${id}/`);

// params (communicator >= 0.5.0): { scope, source, search, page }
export const GET_Suppressions = (params) => communicatorApi.get(`${base()}/suppressions/`, { params });

export const POST_Suppression = (body) => communicatorApi.post(`${base()}/suppressions/`, body);

export const DELETE_Suppression = (id) => communicatorApi.delete(`${base()}/suppressions/${id}/`);

// params: { status, page }
export const GET_Messages = (params) => communicatorApi.get(`${base()}/messages/`, { params });

// C-31: moves scheduled_at to the channel clock only; the next beat run sends.
// F11 `force`: a hand-written (composed) waiting message leaves on the next send run past the window, the closed days
// and the caps (it still counts in the day's total); 409 FORCE_NOT_ALLOWED (not hand-written), 409 NOT_WAITING.
export const POST_SendNow = (id, { force = false } = {}) =>
  communicatorApi.post(`${base()}/messages/${id}/send-now/`, force ? { force: true } : {});

// UX-007 — the mail footer per language: HTML around `{{ legal }}` (the agreements text), sanitised on save.
// U23 / U25: per brand too (blank = every brand: no `brand` param), with the text of its unsubscribe link.
export const GET_Footers = () => communicatorApi.get(`${base()}/footers/`);

const brandParams = (brand) => (brand ? { params: { brand } } : undefined);

// body: { html, unsubscribe_label }
export const PUT_Footer = (language, body, brand = "") =>
  communicatorApi.put(`${base()}/footers/${language}/`, body, brandParams(brand));

export const DELETE_Footer = (language, brand = "") => communicatorApi.delete(`${base()}/footers/${language}/`, brandParams(brand));

// Leads CRM plan 14 (communicator >= 0.5.0) — the approval inbox crosses channels: no channel in its path.
const APPROVALS = "/api/communicator/v2/admin/approvals";

// params: { channel, template_key, mailbox, search, min_age_hours, page, page_size } — oldest first, with `counts`
export const GET_Approvals = (params) => communicatorApi.get(`${APPROVALS}/`, { params });

// At most 100 ids per call; answers { done, failed: { id: why } }. `reject` takes `{ reason, note }` (F18).
export const POST_ApprovalsBulk = ({ action, ids, reason = "", note = "" }) =>
  communicatorApi.post(`${APPROVALS}/bulk/`, { action, ids, reason, ...(note ? { note } : {}) });

export const GET_ApprovalsLog = (params) => communicatorApi.get(`${APPROVALS}/log/`, { params });

// Mailboxes: passwords are write-only (`*_password_set` comes back, never the value). U20–U22: `cc_addresses` and
// `bcc_addresses` (lists, replaced whole on PATCH), `brand`, `signature_html`.
export const GET_Mailboxes = () => communicatorApi.get(`${base()}/mailboxes/`);

export const GET_Mailbox = (id) => communicatorApi.get(`${base()}/mailboxes/${id}/`);

export const POST_Mailbox = (body) => communicatorApi.post(`${base()}/mailboxes/`, body);

export const PATCH_Mailbox = (id, body) => communicatorApi.patch(`${base()}/mailboxes/${id}/`, body);

export const DELETE_Mailbox = (id) => communicatorApi.delete(`${base()}/mailboxes/${id}/`);

// Logs in to SMTP and IMAP: { smtp, imap } codes.
export const POST_MailboxTest = (id) => communicatorApi.post(`${base()}/mailboxes/${id}/test/`, {});

export const POST_MailboxPause = (id, reason) => communicatorApi.post(`${base()}/mailboxes/${id}/pause/`, { reason });

export const POST_MailboxResume = (id, reason) => communicatorApi.post(`${base()}/mailboxes/${id}/resume/`, { reason });

// Sending health: the channel and every mailbox over 24 h and 7 d, the automatic-pause policy, the pause log.
export const GET_Health = () => communicatorApi.get(`${base()}/health/`);

export const GET_HealthPolicy = () => communicatorApi.get(`${base()}/health/policy/`);

export const PUT_HealthPolicy = (body) => communicatorApi.put(`${base()}/health/policy/`, body);

export const GET_HealthLog = (params) => communicatorApi.get(`${base()}/health/log/`, { params });

// Reply classes: the AI profile of the channel and the plan per class (sequence, alert, needs review).
export const GET_ReplyClassProfile = () => communicatorApi.get(`${base()}/reply-classes/profile/`);

export const PUT_ReplyClassProfile = (body) => communicatorApi.put(`${base()}/reply-classes/profile/`, body);

export const GET_ReplyClassPlans = () => communicatorApi.get(`${base()}/reply-classes/plans/`);

export const PUT_ReplyClassPlan = (intent, body) =>
  communicatorApi.put(`${base()}/reply-classes/plans/${intent}/`, body);

export const DELETE_ReplyClassPlan = (intent) => communicatorApi.delete(`${base()}/reply-classes/plans/${intent}/`);

// Why an address gets no mail: the matching do-not-contact rows and the address status.
export const GET_AddressStatus = (email) => communicatorApi.get(`${base()}/addresses/status/`, { params: { email } });

// { is_active } or { autostart }; 409 on a second autostart sequence.
export const PATCH_Sequence = (id, body) => communicatorApi.patch(`${base()}/sequences/${id}/`, body);
