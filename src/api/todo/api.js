import { leadsApi } from "@/api/leads/client";
import { useLeadsChannelStore } from "@/stores/leadsChannel";
import { channelTimeZone } from "@/utils/leadsTime";
import { noteTaskRows } from "@/utils/callResults";

// django-todo admin API v2 (Leads CRM plan 15): tasks of the Leads channel. The same JWT client as leads; the
// module is optional (`isModuleInstalled("todo")`). Due filters read the channel's local day (`tz`).
const base = () => `/api/todo/v2/admin/${useLeadsChannelStore().activeChannelIdx}`;
const tz = () => channelTimeZone.value || Intl.DateTimeFormat().resolvedOptions().timeZone;

// Every task list read tells `callResults` whether the backend has call results (rows carry `result`).
const noted = (response) => (noteTaskRows(response.data?.results), response);

export const GET_Today = () => leadsApi.get(`${base()}/today/`, { params: { tz: tz() } }).then(noted);

// params: owner, status, due, subject_ref, kind (mail, phone, linkedin, meeting, todo)
export const GET_Tasks = (params) => leadsApi.get(`${base()}/tasks/`, { params: { tz: tz(), ...params } }).then(noted);

// `done` (todo >= 0.2.0) creates the task already closed: { outcome, result, next_attempt_at } (a logged call).

export const POST_Task = (body) => leadsApi.post(`${base()}/tasks/`, body);

export const PATCH_Task = (id, body) => leadsApi.patch(`${base()}/tasks/${id}/`, body);

// { outcome, result?, contact_ref?, next_attempt_at? }: a phone task on todo >= 0.2.0 needs `result` (400 on it
// otherwise); only phone tasks take `result` / `next_attempt_at`, which opens a "Call again" task. 409 = not open.
export const POST_TaskDone = (id, completion = {}) => leadsApi.post(`${base()}/tasks/${id}/done/`, completion);

export const POST_TaskCancel = (id, reason = "") => leadsApi.post(`${base()}/tasks/${id}/cancel/`, { reason });

export const POST_TaskReopen = (id) => leadsApi.post(`${base()}/tasks/${id}/reopen/`, {});
