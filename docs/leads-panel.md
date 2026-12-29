# CRM and Outreach panels

Two panels share one codebase (`src/views/Leads`, `src/views/Communicator`, one `index.vue` layout), split along the
backend modules:

| Panel | Id (`meta.panel`) | Paths | Backend | Screens |
|---|---|---|---|---|
| **CRM** | `leads` | `/crm/...` | django-leads (+ todo) | Pipeline · Companies · Tasks · Reports · Settings |
| **Outreach** | `outreach` | `/outreach/...` | django-communicator | Inbox · Approvals · Sequences · Settings |

Both are one-thumb screens at 390 px; a desktop shows the same screens in two columns (`index.vue`, CSS grid only).
Forms → Leads (contact-form leads, `/forms/leads`) is another thing and keeps its name.

**What did not change:** route names (`LeadsInbox`, `LeadsReview`, `CommunicatorTemplates`, `LeadsMailboxes`, …), so every
`router.push({ name })` and every bell mapping keeps working; `src/views/Leads`, the stores, the access areas, the API
(`api/leads/v2/`, communicator's own). Hard-coded path strings are the only thing a move can break: build links by name.

## Panels and munin

- `leads` = CRM, as before. `VUE_APP_PANELS` needs no change on any deploy: `leads` keeps enabling CRM. The CRM panel
  also stays on with `leads` in `VUE_APP_PANELS` when leads itself is absent; it then opens on Tasks.
- Outreach has no `VUE_APP_PANELS` entry: `MODULE_TO_PANEL` (`src/stores/munin.js`) maps `communicator` to `outreach`,
  so the panel appears when munin reports communicator and disappears with it. CRM needs leads, Outreach needs communicator.
  In the env fallback (munin unreachable, or a panel munin does not report) `leads` brings `outreach` along
  (`parseEnvPanels`), a gap filler like every other `VUE_APP_PANELS` entry.
- `src/configs/access.js`: CRM (icon `handshake`, root `/crm/deals/board`, fallback `/crm/today`; areas `leads.companies`,
  `leads.settings`, `leads.gdpr`, `todo.tasks`, `siteintel.audits`) and Outreach (icon `paper-plane`, root
  `/outreach/inbox`, fallback `/outreach/settings`; areas `communicator.conversations`, `.review`, `.content`, `.settings`).
  A user who cannot read a panel's root lands on the first nav entry they can read whose module and version the gate
  allows (the sidebar's own filter, `filterNavRoutes`), else on the panel's fallback: CRM's Tasks, Outreach's settings
  hub (it lists only the sections the user can read). Without communicator that hub is refused too: Home.
- Every nav entry, route and settings section carries the module it needs (`requiresModule` / `meta.module` / the hub's
  filter); a section of a module that is off is not there. `siteintel` (intel card) and `notifications` (header bell,
  `src/components/NotificationBar/`) gate in-view with `isModuleEnabled` — never map them in `MODULE_TO_PANEL`.
- Panel names (`panels.leads` = CRM, `panels.outreach` = Outreach) and the label renames below live in the i18n files
  only; API and route names did not change.

## Navigation

| Panel | Desktop sidebar | Phone bottom bar (max 4) |
|---|---|---|
| CRM | Pipeline (root) · Companies · Tasks · Reports · Settings | Pipeline · Companies · Tasks |
| Outreach | Inbox (root) · Approvals · Sequences · Settings | Inbox · Approvals · Sequences |

Reports and Settings are `desktopOnly`; a settings section still opens from a link on a phone. Review
(`meta.noBottomBar`) keeps the bar off its sticky actions. Approvals carries the draft-count badge (`badge: "approvals"`).

Label renames (labels only, PL and EN; the one list — older sections below use the new names): Deals board → Pipeline
("Lejek"); Stages (company stages) → "Company statuses" (the Settings section and the card's select); Deal stages →
"Pipeline stages"; Today → Tasks; "Do zatwierdzenia" → "Akceptacja" (EN Approvals); Automatic moves → "Reply actions";
Review → "Review draft" ("Sprawdź szkic"); the company card's "Open deal" → "Add deal"; the deal list's status filter →
"Deal status" ("Stan transakcji"). Inbox, Approvals, Review, Sequences and the sending settings are Outreach screens;
Deals, Companies, Tasks and the company card are CRM.

## Old addresses

Every redirect keeps the rest of the path, the query and the hash (`movedTo` in `src/router/index.js`).

| Old | New |
|---|---|
| `/leads/*` | `/crm/*` |
| `/crm/inbox`, `/crm/inbox/:id` | `/outreach/inbox`, `/outreach/inbox/:id` |
| `/crm/conversations`, `/crm/conversations/:id` | `/outreach/conversations`, `/outreach/conversations/:id` |
| `/crm/approvals` | `/outreach/approvals` |
| `/crm/settings/sequences` | `/outreach/sequences` |
| `/crm/settings/templates`, `/crm/settings/templates/:id` | `/outreach/sequences/templates`, `/outreach/sequences/templates/:id` |
| `/crm/settings/mailboxes`, `sending`, `sending-health`, `do-not-contact`, `reply-classification`, `automatic-moves` (+ rest) | the same name under `/outreach/settings/` |
| `/communicator` | `/outreach` |
| `/communicator/templates(/:id)` | `/outreach/sequences/templates(/:id)` |
| `/communicator/sequences` | `/outreach/sequences` |
| `/communicator/settings` | `/outreach/settings/sending` |
| `/crm/stages`, `/crm/settings/lead-types` | `/crm/settings/stages`, `/crm/settings/company-types` |
| a company card `?tab=intel` | the same card, Overview tab |

The CRM root `/crm` goes to `/crm/deals/board` (an older leads, or none, goes to `/crm/today` through the guard); the
Outreach root `/outreach` goes to `/outreach/inbox`. The `NotFound` page (one route for the whole CMS) links to the start
of the panel the first path segment names.

## Test-id contract

`data-testid`s are the contract of the emporium page objects (`cms_pages/` of `entirius-test-package-emporium` and
`entirius-test-package-1`) — rename both together. New in the split: `pipeline-view-switch`, `pipeline-summary`,
`pipeline-sketch`, `pipeline-sketch-caption`, `pipeline-create-stages`, `pipeline-stage-chip`, `pipeline-stage-deals`,
`pipeline-add-deal`, `leads-reports-tab-pipeline` / `leads-reports-tab-history`, `outreach-tab-sequences` /
`-templates` / `-texts`, `communicator-texts`, `texts-empty`, `sequence-texts`, `company-tab-<tab>` (five tabs). The
settings hub's test id follows the panel: `leads-settings` (CRM), `outreach-settings`. `leads-list-toggle` and its two
options are gone (no Conversations | Companies switch any more). `deals-view` (the old Board | List switch) is now `pipeline-view-switch`. Unchanged and still relied on: `inbox-empty`,
`inbox-summary`, `deals-open`. Added by the review round: `pipeline-load-error`, `pipeline-retry`, `inbox-channel`,
`desktop-only-back`; gone: `deals-no-stages` (the list shows `pipeline-sketch`).

# CRM

Panel id `leads`, `/crm/...`. Layout (`index.vue`): a company card (or the add-company form) shows the company list as its
left column from 1440 px; below that it takes the full width. The card lights Companies, as do the company board and the
import (they are Companies' page actions). Desktop-only screens (board, import; ≥ 1024 px) and `page` screens take the
full width; below 1024 px `DesktopOnly.vue` shows "Open on a desktop" and a button back to the route's phone screen
(`meta.desktopBack`: Reports and History go back to the Pipeline) or to Companies.

## Pipeline (start screen)

`/crm/deals/board` (`DealsBoard.vue`) opens the panel: `GET deals/board/` columns, one per deal stage (pipeline stage),
count and totals per currency, an open-deals summary beside the owner chips (default Mine). A Board | List switch
(`PipelineViewSwitch.vue`) leads to the deal list `/crm/deals`; the list is the Deals section below.

- **Desktop:** the stage columns (`DealBoardColumn.vue`, a won or lost column's label in the outcome's colour), drop a
  card to move it. **Phone (< 1024 px):** no drag. The stages are scrollable chips (`PipelineStages.vue`) over the
  picked stage's cards; a stage changes through the card's "Change stage" menu. The first stage shown (the first with
  deals) stays picked across reloads. Both views render a stage's cards through `DealStageBody.vue` (the empty slot,
  "+ Add deal", "Show all").
- **A failed first read:** an error state with "Try again" (`pipeline-load-error`, `pipeline-retry`); a later failed
  read keeps the board and toasts.
- **Empty state A, no stages:** a dashed, muted sketch of five columns (New, Proposal, Negotiation, Won, Lost —
  `PipelineSketch.vue`; a phone shows them as disabled stage chips) with the caption "This is how your pipeline could look". A user with write on `leads.settings` gets
  the header button "Create these stages" (`pipeline-create-stages`): five `POST deal-stages/` calls in order, won and lost
  kinds on the last two; a refusal half way keeps the stages made so far and the board shows them. A user without that
  write sees the same sketch with "The pipeline has no stages yet. Stages are set up by an administrator." and no button.
  The board and the filters appear only once a stage exists. The deal list (`/crm/deals`) shows the same sketch and
  action (`useCreateStagesAction`, `canSetUpStages` in `deals.js`).
- **Empty state B, stages and no deals:** the columns at zero, "+ Add deal" in the first one (not read-only).
- The header action "Deal" opens the deal dialog (below).

## Companies

`/crm/companies` is the list page; `/crm/board` is the company-status board (a Companies view, desktop) and `/crm/import`
the import. See the CRM screens and Companies sections below. The company card has five tabs.

`/crm/companies/:id` is the company card on every width (`Company.vue`, the name as H1, the domain and the status /
company-type selects in the PageHeader meta; below 480 px they stack at full width). Tabs via `?tab=`, in this order:
**Overview** (Details, the site audit card — status and sources in words, fetched only with read on `siteintel.audits` —,
Score, the overview and Company insights; what was the Intel tab, `?tab=intel` opens Overview) · **History** ("timeline": the thread view and the company's
events) · **Deals** · **Tasks** · **Contacts**. A phone opens History, a desktop Overview; notification jumps open
`?tab=timeline`. Write mail (`ComposeDialog.vue`) and the conversation in History stay in CRM. An Inbox row with a
company opens this card; a conversation without one stays in Outreach.
The Contacts tab (`tabs/ContactsTab.vue`) adds, edits and removes contacts — one form at a time, above the
contacts DataTable — with the primary star (one per company, server-side); the fields are `ContactFields.vue`, shared with the add-lead form. Remove
answers 204 (never used, deleted) or 200 (used, anonymised) and the status line says which; anonymised rows are history only.

Desktop screens: `/crm/board` (status columns, drag or the card's "Change stage" menu (`StageMenu.vue`, as on the deals
board) → `companies/<id>/transition/`, refused move snaps back; rule badges from `GET rules/` — the stages payload
carries none), `/crm/import` (U17: `POST imports/preview/` → the column mapping, then `POST imports/` with `mapping`; polls the batch).

**Contact mode and phones (django-leads with `contact_mode`, sales funnel F1/F3).** A company is contacted by Phone,
AI or Personal (`src/utils/contactMode.js`, PL Telefon / AI / Osobiście). The company card's select asks first
(ConfirmDialog with the change's effect: AI starts the automation, Phone and Personal stop it and withdraw waiting
drafts), then `PATCH companies/<id>/ {contact_mode}`. Companies has a Mode column, a mode filter and a bulk "Contact
mode" action (`POST companies/bulk-contact-mode/`); Add company and Import (only with outbound on) take a mode. Phones
are text with a Copy button (`PhoneNumber.vue`), never a `tel:` link: a Phone column and a "Has phone" filter on
Companies, the phone on Add company (`ContactFields.vue`) and on the Contacts tab. The rules editor offers the trigger
`contact_mode_ai`; the timeline reads mode changes, stopped automation, handovers and refused follow-ups
(`leadsLabels.js`), and a draft the service withdrew for a mode change says so. Detected per row, no version gate: the
screens show mode and phone only when the API returns `contact_mode`.

**Owner default and select all (00015 T1, T2).** Companies, Deals and the Pipeline remember the last owner chip per
screen and user (`useOwnerFilter.js`, `localStorage` `leads:owner:<screen>:<user id>`); with nothing picked a manager
opens on Mine, and an empty Mine with no other filter opens All with a line saying so (`owner-fallback`). The company
board has no owner filter. With the whole page ticked Companies offers "Select all N matching" (BulkActionBar
`allMatching`; only on a leads with contact modes, an older one takes ids alone): assign (`companies/assign/`), Set attribute (`companies/bulk-attribute/`) and Contact mode
(`companies/bulk-contact-mode/`) then send `{filter, expected_count}` (the list's `GET companies/` query without sort
and page, `owner=all` left out) instead of `company_ids`. All three answer `{updated, skipped}`; the toast names the
skipped ones (selected, already so). A 409 `count_changed` changed nothing: the list is read again and the toast gives
the new count. The call is synchronous and a mode switch on thousands of companies takes a while, so the bar shows a
status line and holds its actions until it answers (BulkActionBar `busy`, one call at a time). Picking "Select all N
matching" reads the list once more with `selection_token=1`; the token goes with the filter as `expected_token`
(none over 5000 matches), and a 409 `selection_changed` is handled as `count_changed`. `failed` ids of an answer stay
under the list as "N could not be changed" with Retry, which sends those ids as `company_ids` (`companies-bulk-failed`,
`companies-bulk-retry`).

**Calls and the task list (F15, F16; django-todo 0.2.0).** `TaskDialog.vue` asks a phone task's result whenever todo
takes one (munin `todo >= 0.2.0`, or a task row that carries `result`, `src/utils/callResults.js`): Log a call (company
card, Tasks tab) and Mark done of a phone task show the result (required), the contact (the company's contacts with
their phone), the note and "Next attempt on" (opens a "Call again" task). Log a call is one `POST tasks/` with
`done: {outcome, result, next_attempt_at}`; Mark done sends `{outcome, result, next_attempt_at, contact_ref}`; a 400
on `result` / `next_attempt_at` stays under its field. "Meeting booked" opens the add dialog as a meeting with the same
company and contact (`offerMeeting` in `tasks.js`); picking another company there drops the contact. Task rows (Tasks list and the company's Tasks tab) carry `TaskContactLine.vue`:
the result badge of a done call, the contact name and the phone as copyable text. The Tasks list has a kind filter
(all, phone, meeting, mail, to-do; `kind=`); with a kind picked the Due chip reads `tasks/` (overdue + today), since
`today/` has no kind. The company timeline's `task_done` line names the result when leads passes it.

**Retention (F12).** With a backend that answers `GET retention/next-batch/` (`{date, cadence, retention_days, contacts,
companies}`, a dry run) Companies has the filter "Contacts due for anonymisation" (`retention_due=true`) and a line
(`RetentionNotice.vue`): "On <date> the contacts of N companies will be anonymised (contacts: M). Any activity on a
company takes it off this list." The line shows while the filter is on, and without it when the run is at most 14 days
away and takes any contact. The notification itself is the backend's.
`/crm/companies/<not an id>` shows "Company not found" without a request.

## Reports

`/crm/reports` is three tabs (`RouteTabs`, `LEADS_REPORTS_TABS`), each its own route: Pipeline (`LeadsReports`, the
funnel as three tables, origin and period filters), History (`LeadsHistory`, `/crm/history`), both desktop only, and Team
(`LeadsTeamActivity`, `/crm/reports/team`, F13): `GET reports/team-activity/?date_from=&date_to=` (`leads.settings`,
so the tab shows only to those who read the settings; both dates inclusive, at most 92 days, a 400 on `date_to` shown
above the table), the totals per person with their days on expand, a help tooltip on each column, the calls by result
under the number (`calls_by_result`, labels of `src/utils/callResults.js`; `{}` on a todo before call results); on a phone one card per person with the days under "By day". The period
defaults to the last 7 days. A backend without the endpoint (404) shows an empty state.

## Settings (CRM)

`/crm/settings` is the hub of the sales sections (`SETTINGS_HUBS.leads`, `LEADS_SETTINGS_SECTIONS`), two cards:
Sales process — `settings/stages` (Company statuses), `settings/deal-stages` (Pipeline stages), `settings/company-types`
(the old `settings/lead-types` redirects), `settings/custom-fields`, `settings/scoring`; Automation — `settings/rules`,
`settings/analysis` (`LeadsAnalysisProfile`, F8: the `leads.analysis` profile — key, model, prompt, schema, active — and
`fills_attributes`, the company fields the audit fills; a person's value is never overwritten, the audit's proposal
goes to the timeline; the company card marks a value with `attribute_sources[key] === "audit"` as "from audit"; Save
creates the profile when the channel has none; a leads whose profile has no `fills_attributes` gets neither the field nor
its card).

Rules with `arms` (F6, detected by any rule carrying the field, with no rule yet by the `contact_mode` fact): a "Communicate" rule edits 1–5 variants (`RuleArms.vue`:
template, weight 1–1000, share), sent as `arms` with the first variant's template as `template_key`; two variants on one
template are refused before the request. An open rule shows `GET rules/<id>/results/` per variant (`RuleArmResults.vue`,
the shared results table; a removed variant is marked). The conversation names the variant a draft drew when the rule
had more than one (`AbDrawBadge.vue`; `src/utils/leadsAb.js` reads the company's `draft` activities once, only for a
company with `rule_draws`). A rule run with outcome `waiting` reads "Waiting for the draft quota" (F10).
`meta.page`: full width, one scroller, no DesktopOnly wall; every section on PageLayout + PageHeader, its tables
DataTables. Statuses: renames and moves wait for the header Save; reorder = `PATCH stages/<id>/ {order}` per moved stage
(no bulk order endpoint); delete 409 inline. Company types follow the same pattern (rename, reorder by PATCH `order`,
deactivate — all on the header Save — delete 409 inline; the code is fixed after create). A section leads back to the
hub (the PageHeader `back`). Company types are one list for the whole panel — `src/stores/leadTypes.js` (loaded once — a
failed load is retried, logout resets it in `App.vue` together with the Inbox company-name cache
`src/utils/leadsCompanyNames.js` — `label(code)`, `UNKNOWN` built in): Board chips = the active types in order, the
company card's type select, the add-lead form and the template Audience (list column + edit select, shown only with the
`leads` module; an audience a communicator does not send is never sent back).
The sending settings are in Outreach; Templates and Sequences are no longer settings.

# Outreach

Panel id `outreach`, `/outreach/...`. Layout (`index.vue`): the Inbox is the left column; a phone stacks the screens
(Inbox, or the open draft or thread), ≥ 1024 px shows both as columns, a conversation only from 1440 px. Without the
communicator module the panel is not there. There is no Conversations | Companies switch: Outreach lists conversations
only (the company list is CRM's Companies). Every call takes the
channel from `src/stores/leadsChannel.js` (`VUE_APP_LEADS_CHANNEL`, else the required
`VUE_APP_CHANNEL`), never a literal id. Review reads its draft by id (`review/<id>/`, any status).

## Inbox, Review and conversations

The thread view opens the newest thread of `leads.Company:<id>` (closed or not); older threads sit behind one "Earlier conversations" expander (first `threads/` page, more pages on demand, a row's detail loads with the row so its subject and recipient are readable collapsed) that badges an undecided opt-out; a reply that landed before our newest mail expands that section and opens its thread. A reply that sits in an older thread is marked ("The reply is in this thread") and scrolled into view on arrival (the bell carries only `subject_ref`). A waiting bubble shows no clock of its own: it states `sendState(next_slot)` like the Inbox (`src/utils/leadsTime.js`); a reply's quoted history (from its first `>` line) folds behind a toggle. `/outreach/inbox` is one list of every conversation of the channel — one row per `subject_ref` (a company, or any other ref), never one per technical thread (`conversations/`: the newest thread's row, state/draft/waiting/reply from any of its threads, `thread_count > 1` as a quiet "N conversations" hint; 20 per page, a 30 s poll like the bell) behind four `FilterChip`s whose counts come with the list (`counts`): All · Drafts · Waiting · Replies — Drafts is the default while drafts wait. A row keeps one layout and one marker (`InboxRow.vue`; the chip decides it for a conversation in several states): a draft opens Review (the row's draft, even from an older thread, "To:" its own recipient), a waiting mail shows a "Scheduled" badge with `sendState(next_slot)` as its tooltip and Send now while `canSendNow`, a reply its first own line. Other rows open the company card (in CRM, `/crm/companies/:id`), and a conversation without a company opens its newest thread at `/outreach/conversations/:id`. The bell falls back to that view for an unmapped `subject_ref`. The empty Drafts filter keeps the old empty state ("N scheduled, <state>", `inbox-empty`), and the chip bar is `inbox-summary` — both are the emporium `InboxPage` contract. Activity messages are service strings — `activityText` (`src/utils/leadsLabels.js`) turns the known shapes into sentences. Config problems of the screen
(outgoing SMTP) show as `ConfigBanner code="…"` and the AI toolbox state as `AiToolboxHint` (`src/components/ConfigHealth/`),
both fed by the store `configHealth` — see `docs/config-health.md`. `data-testid`s are the contract of the
emporium page objects (`src/entirius_tests/cms_pages/`) — rename both together.

**Escalation (django-communicator with escalation, F4).** Review and the Approvals drawer offer Escalate
(`EscalateDialog.vue`: a person from `review/escalation-targets/`, which needs the review area, and a required note →
`POST review/<id>/escalate/`); the draft leaves the Review queue. Review and Approvals have an Escalated filter, an
escalated draft shows who asked whom with the note (`EscalationNote.vue`), the Inbox and Approvals count the drafts
escalated to you (`EscalatedToMe.vue`), the thread draws `kind="escalation"` as a line (never a bubble) and a bulk
approval that the service refuses with `failed[pk]="escalated"` says so in words. Detected by the `escalation` key on
a draft. There is no bulk escalate.

**Reject reasons (F18).** With a communicator that answers `GET review/reject-reasons/`, Skip (also by swipe), Skip
company and the bulk reject of Approvals open `RejectReasonDialog.vue`: a reason from that list (codes in the panel's
words, `leads.reject_reason.*`; an unknown code keeps the API label) and a note, required for a reason with
`requires_note` (Other). Skip keeps its Undo: the reason rides the delayed skip. The bodies are `{reason, note}`;
an older communicator keeps the free-text reason of Approvals and the bodiless Skip. A rejected draft shows its reason
in Review ("Reason: …", `review-handled-reason`), in the thread's skipped line and in the approvals log
(`src/utils/rejectReasons.js`).

**Send outside the queue (F11).** A waiting (approved / scheduled) hand-written mail (`composed`) offers "Send now,
ignore window and limits" beside Send now (`ForceSendButton.vue`, in the Inbox row, the waiting table of the sending
settings and the thread bubble): a confirmation that it still counts toward today's limit, then
`POST messages/<id>/send-now/ {"force": true}`. Automated drafts never offer it; 409 `FORCE_NOT_ALLOWED` and
`NOT_WAITING` and `RETRY_WAIT` (a soft-bounce retry pending) are said in words and the screen reads the mail again.
Only the author is offered the action (`created_by_id`, `canForce` in `leadsTime.js`); a communicator that names no author
on the waiting message predates forced sends (it answers 200 and ignores the force), so nothing is offered there. The thread draws `kind="forced"` as a line ("Sent
outside the queue by X") and that mail offers no second force. The Inbox row and the waiting table show it only when the
API returns `composed` on the waiting message.

## Sequences, templates, texts and sending settings

`/outreach/sequences` is one nav entry with four route tabs (`RouteTabs`, `OUTREACH_SEQUENCES_TABS`): **Sequences** (`SequenceList.vue`), **Templates** (`/outreach/sequences/templates`, `TemplateList.vue`; edit at `.../templates/:id`) **Texts** (`/outreach/sequences/texts`, `SequenceTexts.vue`: one card per sequence with its text pool and an add form) and **Results** (`/outreach/sequences/results`, `Results.vue`, below). The entry is lit on every tab and in the template editor. `/outreach/settings` is the hub of the sending sections (`SETTINGS_HUBS.outreach`, `OUTREACH_SETTINGS_SECTIONS`), two cards: Sending — Mail accounts (`settings/mailboxes`), Sending (`settings/sending`), Sending health, Do not contact; Replies — Reply classification and Reply actions (`settings/automatic-moves`). Reply actions are leads data (`leads.settings`, `stage-events/`), so that one section also needs the leads module and is absent without it.

Template edit sends `auto_approve` back unchanged (Grappelli-only). The template screen has three tabs (`BasicTabs` in the
PageHeader, `?tab=template|workbench|results`; a tab mounts on its first visit and then stays):

- Workbench (`TemplateWorkbench.vue`, F9): drafts side by side on the unsaved prompt, never saved. With the CRM,
  `leads.settings` (draft previews are calibration) and `leads.companies` read (search and draw): pick up to 5 companies (search) or draw 2–5 (`GET companies/sample/?stage=&lead_type=&contact_mode=&n=`),
  then one `POST companies/<id>/draft-preview/ {template_id, version?}` per company in parallel; `version` carries only
  the changed fields (an unchanged prompt sends none, so an older communicator still answers; one that refuses `version` itself makes the
  card say to save first). A CRM without
  `draft-preview/` falls back to the six context values read from the company card through `test-generate/`. Without
  the CRM: `test-generate/` with a hand-written JSON context, prefilled with the template's placeholders. A card shows
  subject, body, model, tokens, cost and the rendered prompt (collapsed); a failed company says why on its card (the
  API's `details` descriptions, e.g. "missing placeholders: body" for a static follow-up whose `{{ body }}` only a
  sequence step gives).
- Results (`TemplateResults.vue`, F5): `GET templates/<id>/results/?date_from=&date_to=`, one row per version, newest
  first. `/outreach/sequences/results` (`CommunicatorResults`, a fourth Sequences tab) is `GET results/` for every
  template, each row linking to its template's Results tab. Both default to the last 30 days; the period hint says
  which day a number counts on. A backend without the endpoint (404) shows an empty state. The table
  (`src/components/OutreachResults/`: `ResultsTable`, `ResultsBreakdown`, `ResultsPeriod`, `useResults`) is shared with
  the A/B results of a rule. `GET templates/` is unpaginated (every template of the channel in `results`) and takes no `is_active`
filter, so the Communicate modal filters the full list client-side. Settings: mail footer per language (`SettingsFooter.vue`: HTML around `{{ legal }}` — the agreements text at send time; the server sanitises on save and answers with the cleaned HTML, which goes back into the field; languages = footers + template languages; preview in an empty-sandbox `<iframe srcdoc>` with a sample legal text; no footer = the legal text alone), send policy (holiday country is set
per channel — the SendPolicy API has no country field, so it is read-only here), channel mode (`PATCH channel/` never carries `live_enabled`; sandbox needs a
mailbox), suppressions, waiting messages (`approved` + `scheduled`) with Send now =
`messages/<id>/send-now/` (moves `scheduled_at` only; a mail already at the channel clock cannot be pulled
any earlier, so it offers no second Send now — a reload keeps that). The departure column is a state, never a
clock that slides: `sendState` (`src/utils/leadsTime.js`) names an hour only for a `next_slot` in the future,
else it says due / daily cap reached / waiting for the window with its hours; a used-up cap wins over any slot and
a closed window (policy `windows`, channel time zone) never shows a clock. `next_slot` (outbox endpoint, `GET_WaitingMessages`)
is the one slot the Inbox rows, the Review confirmation (looked up after accept), the thread bubbles and this table all read, so no two screens disagree. The waiting table (DataTable, the recipient under the company) keeps Send now inside the card at 1280 px with the sidebar open; `scheduled-row` + `data-message` sit on the row through DataTable `rowAttrs`. Sequences: create (no step edit API). Texts tab: the text pool of every sequence: add, edit in place through the row's edit square (future follow-ups only), remove — a text a thread already got is deactivated, not deleted (DELETE answers 200 with the row instead of 204), listed dimmed with Restore (`TextPool.vue`).

Sending (`SettingsPolicy.vue`) also holds the closed days (`closed_periods`: from, to, optional label; F2) next to the
windows, saved with the page's Save; no mail leaves and no sequence step is made on them. The section is there when
the policy carries `closed_periods`. Sending also picks the default person for escalated drafts
(`SettingsEscalation.vue`, channel `escalation_target_id`, shown when the channel carries it).

Daily draft quota (F10): Sending holds the channel's `draft_quota_percent` (`SettingsDraftQuota.vue`, 0–500, default
125, `PATCH channel/`; shown when the channel carries it) with today's quota under it. `DraftQuota.vue`
(`src/components/DraftQuota/`) is one line in Approvals' header: "Drafts today: used / quota (percent of the sending
cap)" or "Closed today", plus the companies waiting for a later day as a link to Companies with `?draft_waiting=true`.
It reads leads `GET drafts/waiting/` with `leads.companies`, else communicator `GET drafts/quota/` with
`communicator.review` (no count of waiting companies), and shows nothing on a 404.

## Sender settings (U20–U25, Outreach → Settings → Mail accounts)

A user may have several mailboxes. The mailbox form (`MailboxEdit.vue`) carries `brand` (a slug, lower-cased before
the save, checked against `[a-z0-9.-]{0,32}`; the hint lists the brands already on the mailboxes), CC and BCC as two address lists (`AddressList.vue`: Enter or leaving the field adds, several at once split by commas / spaces,
lower-cased, no duplicates, at most 10; a wrong address stays in the field and holds the Save) and the signature HTML
with a sandboxed preview (`MailPreview.vue`, shared with the footer). `cc_address` is gone. The list shows a Brand
column once a mailbox has one. The footer card (`SettingsFooter.vue`) is one
footer per brand and language: a brand select (blank = "All brands"; brands = the mailboxes' plus the footers',
shown only when there is one) beside the language switch, both behind the discard confirmation; `PUT_Footer(language,
{ html, unsubscribe_label }, brand)` / `DELETE_Footer(language, brand)` send `?brand=` only for a brand. The
unsubscribe link text (blank = the mail language's default, as the placeholder) previews at `{{ unsubscribe }}`, else
in 11 px grey under the footer, as the server builds it. Brands come from `src/utils/mailBrands.js` (`GET mailboxes/`; unreadable = no brands) for the mailbox form hint and
the footer selector. A company's sender brand is no CMS field: it is the company attribute `sender_brand` (a select the
operator defines under Settings → Attributes, option values = mailbox brand slugs) and shows in the card, the list
filter and column (when the definition has "show in list") and the import mapping like any other attribute. The
Companies bulk bar has a generic "Set attribute" (`CompanyAttributeDialog.vue`): pick a company attribute, then its value in the input of its kind
(`CustomFields.vue`) or "Clear value" (`POST companies/bulk-attribute/ {company_ids, key, value}`, null clears, at
most 200); hidden without company attributes.

## Outbound screens (django-communicator / django-leads 0.5.0)

Every one is dormant on an older backend: the nav entry, the hub section and the route (`meta.moduleVersion`, checked
by the guard with `isModuleAtLeast`) need 0.5.0; the in-view parts ask `outboundOn(munin, module)`
(`src/utils/leadsOutbound.js`, also the reply-type tones, the mailbox states and `problemText` for a draft's
`blocker`). `/outreach/approvals` (a phone-bar entry too, nav `badge: "approvals"` from `src/stores/approvals.js`, a 30 s poll the
panel wrapper starts with read on `communicator.review`) is the only cross-channel screen (its header says "all
channels"; the Inbox names its channel, `inbox-channel`): the approval endpoints carry
no channel; a row of the active channel opens Review, another channel's row a drawer with its own Approve / Reject;
bulk calls go in chunks of 100. Settings sections (`OUTREACH_SETTINGS_SECTIONS`, one hub card per `group`):
`settings/mailboxes` (+ `/:id`, `new` adds; passwords are write-only — the form never holds a stored one and never
sends an empty one; the bell maps `communicator.Mailbox:<id>` there), `settings/sending-health`,
`settings/automatic-moves` (leads `stage-events/` and communicator `reply-classes/plans/` on one Save, one request per
changed card; the reply part sits in `ReadonlyArea` `communicator.settings`), `settings/reply-classification`,
`settings/do-not-contact` (replaces the Send settings suppression card; keeps its test ids). The Inbox row and the
thread bubble show the reply type (the row's class fields, else one `replies/` page), Review asks the approvals list for
the draft's `blocker` and disables Send with it, a contact row opens `SendCheckDialog` (`mailable/`), Import sends
`run_rules`, Sequences save `is_active` / `autostart` on change.


## CRM screens (django-leads 0.5.0, django-todo)

Every part is dormant on an older backend (`outboundOn(munin, "leads")`, routes `meta.moduleVersion`); tasks also
need `isModuleInstalled("todo")` and read on `todo.tasks` (`src/api/todo/api.js`, the leads JWT client, `tz` = the
channel's time zone). `/crm/today` (Tasks, formerly Today; no area: its blocks gate themselves) lists the caller's tasks by chip (Due now
= `today/` for "Mine", else `tasks/?due=overdue` + `?due=today`; Upcoming, No date, Done, Cancelled = `tasks/` pages;
a cancelled row says who, when and why (`cancelledLine`, `views/Leads/tasks.js`; the date stands once, the due badge
just says "Cancelled"), reopens, never edits; the company card's Cancelled tasks are the same row) and the
drafts / replies waiting (links to the Outreach Inbox chips, `/outreach/inbox?filter=draft|replied`). The company card's Tasks tab lists the 20
newest cancelled tasks under the open ones (U5); every History line of the card ends with its author (`activityActor`). `/crm/companies` is a page: search,
owner chips, every filter (`attr.<key>` for `show_in_list` attributes), the sort (allowlist: `last_activity_at`,
`score_points`, `owner__username`) and the page live in the URL; the API pages (20) and filters; bulk "Assign owner"
(`companies/assign/`). The card adds Details (owner from `assignable-users/`, origin, custom fields; a PATCH of what
changed), Score (the last `score` activity's reasons, Score now; 409 `no_scoring_profile` → "Set up scoring"),
Tasks (`subject_ref = leads.Company:<id>`, inside `ReadonlyArea` `todo.tasks`), Write mail (`ComposeDialog.vue`:
the gate's `mailable/` answer disables Send with its reason; 409 `not_eligible` / `no_legal_basis` under To) and the
contact custom fields. One task dialog (`TaskDialog.vue`) adds, edits, logs a call (a phone task created, then done)
and closes a task with its outcome; its company picker (Add task from Tasks) asks `companies/?mine_first=true` and,
with nothing typed, says "showing X of Y" in a line under the picker (U6; a live value, never a hint). Custom fields render through `CustomFields.vue` + `customFields.js`
(`fieldsFromDefinitions`, `validateValues`, `changedValues`, `formatValue`: the boot per kind). Settings sections:
`settings/custom-fields` (`?entity=` company | contact | deal; the key is fixed after create, a 409 on the kind locks
it; reorder = one PATCH `order` per moved row), `settings/scoring` (one active profile; Save creates it) and
`settings/rules` (conditions from `GET fields/`); Scoring and Rules share `ConditionRow.vue` (ops per kind, "is empty"
hides the value). `/crm/reports` (desktop; the Pipeline tab) is the funnel as three tables, origin and period filters. `/crm/history` (desktop, U11; the History tab of Reports) is
the channel journal (`GET activities/`, server-paged): when, who, what, on what (company link · deal), reason in its own
column (left out of the sentence; a coded one — `reply:not_now`, `wrong_person` — as its label, a typed one as
typed); filters person (`activities/actors/`: one entry per person, and one Import for every batch), kind, period, company (`views/Leads/history.js`); the filters and the page live in the URL (Back from a company card
keeps them) and an older answer never replaces a newer one. Never parse a
`subject_ref` / `contact_ref` in a view: `src/utils/subjectRef.js` builds and reads them.

## Deals (django-leads 0.5.0)

Dormant on an older backend like the CRM screens (`meta.moduleVersion`, nav `minVersion`); deals ride
`leads.companies`, deal stages `leads.settings` — no new area. `/crm/deals` (`Deals.vue`, every width; the List of the Pipeline
Board | List switch) lists `GET deals/`: search, owner chips (default Mine), status (default Open; cleared = `kind=all`),
deal stage and the expected-close range (`close_from` / `close_to`, written as one change), the sort (allowlist:
`expected_close_date`, `value_one_off`, `value_recurring`) and the page live in the URL; a phone shows deal and
stage only (every other column has a `priority`). `/crm/deals/board` (`DealsBoard.vue`, the Pipeline start screen above, every width) shows `GET deals/board/` columns (`DealBoardColumn.vue`,
`DealCard.vue`; both boards share `board.scss`, one column and card shape): count, totals per currency (`deals.js`
`totalLines` — one line per currency, never added across; a won or lost column and its cards' values in the
outcome's colour),
the first 25 deals and "Show all" (the list filtered by the stage). Every move — row select, card select, drop, the
deal card's Mark won / Mark lost / Reopen — goes through `useDealMove.js`: a lost stage opens `LostReasonDialog.vue`
(a reason is required; the lost stage is picked only when the channel has more than one), a refusal or a cancelled
reason snaps a dropped card back. `/crm/deals/:id` (`Deal.vue`) is the deal card: kind badge, company link and stage
select in the header; Details (`DealDetails.vue`: values, currency, period, expected close, contact, owner, custom
fields of entity `deal`; a value without a currency is refused on Currency); Tasks (`tabs/TasksTab.vue` with `deal`:
`subject_ref` / `subject_label` from the deal); History (`GET deals/<id>/activities/`, moves in stage labels). The
company card gains a Deals tab (`tabs/DealsTab.vue`, `GET companies/<id>/deals/`, chips with the card's `deals`
counts); "Add deal" (`DealDialog.vue` + `DealForm.vue`) pre-fills the company, its name as the title, the primary
contact and the channel's default currency (`GET channel/` — `leads.settings`; unreadable = the API fills it), owner
and stage are the server's. Settings → Pipeline stages (`DealStages.vue`): label and kind per row, one page Save for the
changed rows (the unsaved state beside it, a toast when they landed), reorder by the arrows, delete (the dialog counts
the stage's deals first; a 409 → "This stage holds deals") and Add. Amounts stay decimal strings (`BasicInput format="money"`,
shown through `formatCost`). The bell maps `leads.Deal:<id>` to the deal card.

**Deal archive (django-leads with `archived_at`).** A won or lost deal's card shows Archive beside Reopen, both in
sight (U7; `POST deals/<id>/archive/`, no confirm, no more menu on a closed deal); the archived card shows a `neutral`
"Archived" badge beside the kind, one primary Restore (`POST deals/<id>/restore/`), the stage select disabled and no
Edit; History stays. Both calls return the deal, the card turns into its other state and toasts; a 409 is the API's
sentence. The Deals list (not the board) has two tabs under its header, Active · Archived (`BasicTabs`
`deals-tab-*`, also for a read-only role; U7): Archived puts `?archived=1` in the URL, the list asks `archived=true`,
the title reads "Archived deals", the status select is hidden (search, owner and stage stay), rows show the Won / Lost
badge and the empty state is "No archived deals"; Active drops `archived` and the list is as it was. The status filter
is Open / Won / Lost. The tabs are always on the list, on every filter and over an empty list (archiving ships with
the module version the panel requires); the card's Archive appears only once the deal carries `archived_at`. Back on
the deal card, on Add company and on the company card is `goBackTo(router, fallback, { fromAnywhere: true })`
(`composables/useNav.js`): back in the history (the list with its tab and filters), else the fallback. The board and
the company card's Deals tab list no archived deal. History reads `deal_archived` / `deal_restored`.
A read-only role sees neither Archive nor Restore (`mutates`).

# Acceptance history

## Supervisor's walk before the owner's acceptance (plan 34)

- **Archived on the Deals list**: always there, also for a salesperson whose Mine list is empty; no detection of
  `archived_at`.
- **Not an opt-out**: beside Confirm opt-out, the secondary "Not an opt-out" (`dismiss-optout`) posts
  `replies/<id>/dismiss-optout/` (`POST_DismissOptout`), no confirm — nothing is blocked by it; then the conversation,
  the card's contacts and History reload (`changed`) like Confirm opt-out. The dismissed reply is a plain reply
  (`reply_kind` `reply`): no opt-out mark, its Next line follows the plan of its class. A read-only role sees neither
  button (`mutates`).
- **Cancel**: the button that leaves a Leads dialog or sheet with an action of its own reads "Cancel" (Log call and
  every task dialog, the deal dialog, the lost reason, Write mail, Check an address); "Close" stays only where the dialog
  has nothing to do ("Why no mail?", a stage that still holds deals). A ConfirmDialog names what is kept ("Keep task"
  beside "Cancel task"). `tests/unit/views/Leads/dialogLabels.spec.js` walks the panel's files.

## Owner's decisions after walk 4 (plan 33)

One rule: the same thing looks the same everywhere.

- **A mail names its mailbox**: every bubble of `ThreadTimeline` starts with "From <address>" (`timeline-from`) from
  the timeline entry's `from_email` — the sender of a reply, the mailbox our mail left or will leave from (sent,
  scheduled, draft, and inside a skipped draft's closed line). Review says it beside the recipient
  ("From … · To: …", `review-from`), read from the draft's entry in `threads/<id>/`. An empty `from_email` (an older
  communicator) or a failed read: no line.
- **Log call asks one thing**: `TaskDialog` in `call` mode has one field, Outcome (required), on every width; it
  creates the phone task "Call" about the card's company, owned by the caller, and closes it with the outcome.
- **Reach in Do not contact**: Add to the list offers Reach — This channel (default) / All channels — sent as `scope`
  (`channel` / `install`). An older communicator refuses the field: the first refusal (a field error on `scope`)
  sends the entry again without it and the page stops offering Reach.
- **Every conversation on the card**: History shows the newest conversation open and lists the other N−1 under
  "Earlier conversations (N−1)" from the start, each opening in place; the heading still folds the list. The count is
  `threads/?subject_ref=` minus the newest — the same threads the Inbox row's `thread_count` counts. The fourth walk
  saw one conversation because the list sat folded behind its heading.
- The bell's reply titles have one shape, "Reply from <sender> — <type>" (a suspected opt-out "… — Possible
  opt-out"); the bell swaps the address for the company name and matches no title by its beginning.

## Acceptance fixes, walk 4 (plan 31)

- **Next line of a reply** (`replyNextLine`, `src/utils/leadsLabels.js`): one function, five phrases — a confirmed
  opt-out (the reply's opt-out row confirmed, or the thread's sequence stopped as `optout`) "no more mail to this
  contact"; a possible opt-out (an unconfirmed opt-out row, `reply_kind` `suspected_optout` or the class
  `unsubscribe` when the timeline carries no `reply_kind`) "nothing is sent until you confirm the opt-out or mark it
  as not one"; `stop` "the sequence is stopped";
  `pause_until_return` with a return date "the sequence resumes on <the day after it>"; any other pause "the sequence
  is paused until you resume it". The newest reply takes what was applied to the thread's sequence, an older one
  the plan of its class. "Back on <date>" stays beside it.
- **Review confirms in place**: after Skip and Send the next draft opens at once with one line above it
  (`review-confirmation`, `role="status"`, 4 s; out of the flow while empty): "Skipped — this mail will not be sent",
  "Accepted — goes out within minutes" (an open window) or the send-state sentence. No toast, no full-screen panel;
  an empty queue keeps the screen with the line above an empty state whose button goes back (Inbox or Approvals).
  Skip can be undone (U1): beside its line an Undo button (`review-undo`) stands for the same 4 s, and the
  `skip/` call waits until then (sent at once by the next Skip or Send and on leaving the screen; a browser closed
  in that time sends nothing, the draft stays to review). Undo reopens the skipped draft — it never left the queue;
  a `review/next/` answer naming that draft reads as an empty queue.
  "Draft N of M" counts in the Inbox's order (`conversations/?state=draft` rows, then the drafts no row shows).
- **Swipe intro (U8)**: on a phone the first draft carries a one-time note above it (`review-swipe-intro`,
  `role="note"`): "← Skip · Send →" with Got it. Got it or the first swipe hides it for good in that browser
  (`localStorage` `cms_leads_swipe_intro_seen`; blocked storage = shown again next visit). The small muted
  `review-swipe-hint` under the draft stays. A desk never shows either.
- **Approvals**: a bulk refusal stands in the Problem cell (`fit-content(20rem)`, it wraps; the table keeps its width);
  the Skip dialog says "These mails will not be sent."; Age reads today / 1 day / N days.
- **Settings forms** (`src/utils/leadsForm.js`): `missingFields` names an empty required field before the request
  ("Give the key"); `fieldText` / `apiFieldErrors` put an API field error on its field from a map of known messages,
  anything else "Check this field" — the raw text never shows. Custom fields, Rules, Reply classification, Mailbox,
  Do not contact, Stages, Company types, Deal stages, Sending health and the Approvals skip reason use them.
- **Deal stage delete** reads `deals/?stage=<key>` (archived and not, `page_size=1`) first: with deals "N deals
  stand in this stage. Move them first." and only Close; without "No deal stands in this stage." and Delete; an
  unreadable count asks as before (the 409 stays inline).
- **Templates** say under the heading that they come with the mail module and are changed, not added, here.
- **Smaller**: "Skip and do not contact the company"; Tasks' Done chip says how it fills and Reopen refreshes Due now;
  the empty Inbox pane speaks of the active chip; Why no mail? reasons start upper-case, the badge keeps its width;
  the company Overview leaves out name, stage and type (the header has them), an unknown type reads "Unknown"; a
  conversation without a company is headed by the other side once; an empty deal chip names what the others hold;
  Stages and Deal stages order by the arrows with a secondary Add; Cancel on the field dialog; Polish uses
  "wiadomość" for a mail; `MobileFilterPanel` leaves room above a select's floating label.

## Acceptance fixes, walk 3 (plan 26)

- **Skip** (never Later) is the action that leaves a draft unsent, in Review (button, swipe hint, the toast "Skipped —
  this mail will not be sent", the page of a skipped draft's address) and Approvals (bulk bar and drawer; still the
  `reject` action of the API). A rejected draft on the timeline (communicator's `rejected_by`, `reject_reason`) is one
  closed `<details>` line in the conversation and in History: "Draft skipped by <name> · <date>", or for a draft the
  service withdrew "Draft withdrawn · <reason>"; it opens to the text (`ThreadTimeline.vue`).
- **Bulk answers**: `bulkAnswer` (`src/utils/leadsBulk.js`) words the answer of every bulk action of the panel (Approvals
  approve and skip, Companies' assign owner). Approvals keeps it on screen (`approvals-result`) until the list is
  filtered again; a refused row stays ticked with its reason under the recipient (`approval-refused`).
- **Recipient problems**: the `blocker` sentences of a recipient who may not be mailed (communicator's address check,
  the leads outreach gate) read as the panel's words (`problemText`, `src/utils/leadsOutbound.js`); the login test's
  `certificate` answer has its sentence and its next step.
- **Unknown address**: one catch-all route (`NotFound`, `src/views/NotFound/NotFound.vue`) for the whole CMS; the global
  guard gives it the panel its first path segment names (the shell's side menu and crumbs follow), and the page links
  to that panel's start (for `/crm/…`: the pipeline). Company types live at `settings/company-types`; `settings/lead-types`
  redirects (route name `LeadsLeadTypes` and the API names stay).
- **Fresh card**: a confirmed opt-out (newest or earlier conversation) emits `changed`; the card reloads its contacts,
  History and tasks.
- **Words and dates**: "Back on <date>" is a reply's return date, "The sequence resumes on <date>" History's
  `resume_at`; the Next line repeats no date and, for the newest reply without a class, reads the thread's sequence
  state. A waiting mail's badge is "Scheduled" (the departure its tooltip, a line under the bubble on a phone); a
  suppressed message is "Not sent". A row switch reads Active / Off (`activeLabel`); Companies' Company type reads
  "Unknown" (muted) for none; the List / Board switch follows a language switch (`listBoardOptions`). History: every
  activity kind of leads has `leads.activity.kind.<kind>` in both locales and the fixed service messages
  `leads.activity.msg.*`; an unknown message reads as its kind, never the service's English.
- **Smaller**: Tasks' task row opens its company on a phone; an Inbox reply row carries Replied once; Why no mail?
  only beside a blocked contact; a done task's Due says when; Stages order by the arrows only; an empty rule says it
  runs for every company; the Deals filter badge ignores the default status; mailbox addresses break after the "@".

## Acceptance fixes, walk 2 (plan 24)

- **Layout**: below 1440 px a company card and a conversation take the full width (`leads--focus` in
  `src/views/Leads/index.vue`, CSS only; the column stays mounted, hidden); from 1440 px the column stays beside them
  and marks the open company's row by its `subject_ref`. The Inbox chip lives in the `leadsThread` store, so a remount
  (Tasks in between) comes back on it. A Conversation is headed by its company (`subject_label`), else the other
  side's address, and has Back on every width.
- **API fields of plan 23**, each with the first round's workaround only for a response without it: contact
  `mail_block` (the badge, red "Blocked" with the reason as its tooltip), conversation list `needs_review=true` (Tasks
  "N replies need review"), timeline `reply_id` (Reply) and `composed` (the "Mail written by hand" tag, also on a
  draft row of the Inbox; the desktop History tab reads no activities when the entries carry it), rule run
  `company_name` ("Last runs"), and an import report without `ignored_column:` rows (an older one's are dropped).
- **Words**: Conversation (never thread), Company type (never Lead type; API names stay), Later for the defer button of
  Review, Close for every dismiss (plan 34: Cancel on a dialog with an action), message states as capitalised badges with Draft for a draft. Import reasons and
  statuses: `importReasonLabel` / `importStatusLabel` (`src/utils/leadsLabels.js`).
- **Review** goes on to the draft below in the Inbox order (else above); a draft address that left the queue says what
  happened to it and offers "Next draft" (`GET_ReviewMessage` returns the draft in any status, `null` on 404).
- **Deals**: a board card moves by "Change stage" (`StageMenu.vue`, a BasicMenu of the other stages, `deal-card-stage`;
  the companies board's cards use it too, `board-card-stage`); a refused move or a
  closed reason dialog reads the board again and every read remounts the columns (`version` key) — the next drag
  starts on fresh lists. The deal card: the stage select on its own labelled line; open: more menu (Delete deal) · Mark lost
  · Mark won; closed: Archive · Reopen. An empty Mine offers "Show all deals" when the channel has open deals; a phone row carries the value.
- **One Save** (`src/views/Leads/saveAction.js`): every Leads settings page saves from one Save in the header, greyed
  with "Nothing to save" (`ActionBar` action `title`) until something changed. Send settings: the cards expose
  `{ dirty, save }` and the page saves only the changed ones (each card keeps its own error); Stages and Company types
  keep renames, switches and moves until Save.
- **Tasks**: the dialog gets the stored task (the Tasks row shows kind and owner as words); on a phone a task is stacked
  lines with Mark done as an icon, the Tasks chips wrap.
- **Administration**: the read-only notice is a flat warning bar (`PageLayout`); read-only Rules offer "View rule";
  Templates show the language by name; a mailbox address is a link; Sending health shows an over-limit rate as one
  warning badge and an automatic pause as "<rate> of <n> sent".

## Acceptance fixes, desk work and administration (plan 22)

- **Words, not codes.** Test login says each part (`ok`, `not_configured`, `no_password`, `auth_failed`,
  `unreachable`) in words with the next step (`leads.mailbox.test_result.*` / `test_next.*`), right under the header.
  A rule's Last runs read through `ruleRunText` (`src/utils/leadsLabels.js`): the result in words, the company by
  name as a link (one `GET companies/<id>/` per company of the last ten runs; the run carries only the id). The pause
  log's "By" is `user_name`, "Automatic" without a user, "—" from a backend that sends no name. Today's sending is
  "11 of 40" / "11 (no cap)" (`sentToday`).
- **Import** (leads ≥ 0.5.0): Owner (`owner_id`, pre-set to the caller, empty = no owner), the custom-field columns
  (`attr.<key>`, `contact.attr.<key>`), the report's `ignored_columns` and `automation_started_count` (each line only
  when the API sends it); the way back below 1024 px and the crumbs go to Companies.
- **Import, column mapping** (U17, django-leads with `imports/preview/`): the file (`.xlsx` or `.csv`) goes to
  `POST imports/preview/` first; `ImportMapping.vue` shows one row per file column — name, up to three samples, the
  field select (Skip, then the company, contact and custom fields from the response's `fields`; built-in fields named
  in the UI language by key, custom ones by their label) and the server's `level` as Sure / Check it / Not recognised
  with its reason or source (`views/Leads/columnMapping.js`). A changed field is the user's (Sure); a proposal the user
  skipped reads Skipped. 400 ms after a change the rows come again from `POST imports/preview/` with `mapping` (not
  while two columns share a field). Two columns on one field, a full name together with a first or last name
  (`nameConflict`; the server refuses that pair), or no column for the domain, website or e-mail, keep Import disabled
  and say why. Picking another file drops whatever the previous one still has in flight (`runId`). The preview table
  scrolls sideways inside its card when many fields are mapped. Import =
  `POST imports/` with the same file and the mapping of every column (`{column: field | "ignore"}`); the report adds
  "Where the columns went" from the batch's `column_mapping`. A 400 reads by its `details[0].issue`. A backend without
  the preview (404 / 405) imports the file straight away, as before. Read-only (viewer): no Check / Import, the field
  selects disabled.
- **Reports**: the first card is the Funnel — per stage "% of the first stage" = entered ÷ the first stage's entered.
- **Sending health**: a rate over its limit carries the warning badge also below the minimum sample and on the
  channel line; the thresholds say "(%)".
- **Read-only**: every Settings section hides its add forms, row writes and Save for a role without the write area
  (`tests/unit/views/Leads/SettingsReadonly.spec.js` and each section's spec).
- **Approvals**: the bulk bar rides the PageLayout footer above the pager (pinned at the bottom, the rows never move
  when the first one is ticked); no row checkboxes read-only; at a desk
  Tasks' drafts counter opens Approvals, and a draft opened from Approvals (`?from=approvals`, `FROM_APPROVALS`)
  keeps Approvals in its crumbs and as its way back.
- **Hub**: each section has one line saying what it changes (`leads.settings.about.<key>`).
- **Boots**: a `max-content` DataTable column no longer truncates by default; a disabled primary button and a
  disabled select take the one disabled look; BasicDatePicker shows its value in the UI locale ("Pick a date" when
  empty); the crumbs drop a `crumbParent` that is the nav entry's own page.

## Acceptance fixes, a salesperson's day (plan 18)

- **History in words** (`activityText(activity)`, `src/utils/leadsLabels.js`): a line with a known `data.event`
  (reply, task_created / done / cancelled / reopened, composed, sequence_stopped / paused, deal_opened / moved / won /
  lost / reopened / deleted / archived / restored, owner_set / cleared, a stage move with `from_label` / `to_label`) renders from
  `leads.history.event_*`; the stored `message` only for an unknown line. Message and thread states are StatusBadges
  (`messageTone`, `threadTone`).
- **Reply** (`reply-compose` on an inbound bubble, `src/utils/leadsReply.js`): ComposeDialog with the reply id, "Re:"
  subject, the quoted reply and the sender's contact. The timeline carries no reply id: the reply is found among the
  thread's replies by its time (as the opt-out lookup does). Confirm opt-out goes through a ConfirmDialog.
- **Hand-written mail**: a `composed` activity (`data.message_id`) marks its message "Mail written by hand"; the card's
  activities are the only source, so a conversation page without a company keeps the Follow-up tag.
- **Refresh**: a sent mail, a draft request or a saved task reloads the card (`changed`); Thread reads itself again
  when the card hands it a new `refresh` object.
- **Tasks**: Edit (`task-edit`, the title link `task-title-link`) and Cancel task with a reason; the dialog takes away
  a live success toast when it opens; the Tasks chip is `?chip=`. Dates: `formatLeadsDay` / `formatLeadsDateTime`
  (`src/utils/leadsTime.js`).
- **Approvals**: the company from `subject_label` + `subject_ref` as a link, the channel by its PIM name, an "Approve N
  drafts?" step. **Inbox** `?review=1`: only the loaded conversations whose newest reply needs review (client-side).
- **Company card**: `BasicTabs wrap`; stage and lead-type selects in their own labelled row; Back = `router.back()`
  when the history has a previous entry, Companies otherwise (Add company replaces itself with the card).
- **Deals**: the board is a grid of stage columns sharing the width (min 7 rem; a longer pipeline scrolls), each
  column body a drop target with an empty line; `useDealMove` toasts every move.

