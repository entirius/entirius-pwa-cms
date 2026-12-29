import { ref } from "vue";
import { formatDate } from "@/utils/format";

// A slot this close to now is the send run's to take — no clock is promised for it.
const SEND_RUN_GRACE_MS = 60 * 1000;

// The channel's send policy (send settings), read by the Leads layout and by the waiting table.
export const channelTimeZone = ref(undefined); // unset = the browser's
export const capReached = ref(false);
export const sendWindows = ref([]); // [{ start: "08:00", end: "17:00" }] in the channel time zone

const hhmm = (value) => String(value).slice(0, 5);

// The backend's slots ignore the daily cap, so only the policy tells a waiting mail nothing leaves today.
export function applyPolicy(policy) {
  channelTimeZone.value = policy?.timezone || undefined;
  capReached.value = Boolean(policy) && policy.sent_today >= policy.daily_cap;
  sendWindows.value = (policy?.windows || []).map((w) => ({ start: hhmm(w.start_time), end: hhmm(w.end_time) }));
}

const localHhmm = (now) =>
  new Date(now).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: channelTimeZone.value });

// Without known windows nothing claims the window is closed.
function windowOpen(now) {
  if (!sendWindows.value.length) return true;
  const time = localHhmm(now);
  return sendWindows.value.some(({ start, end }) => start <= time && time < end);
}

const windowHours = () => sendWindows.value.map(({ start, end }) => `${start}–${end}`).join(", ");

// What a waiting mail may honestly say about its departure — the one helper every screen uses. `slot` is the
// backend's `next_slot`, which ignores the daily cap: a used-up cap wins over any clock, a closed window names its
// hours, and only a future slot inside an open window is a clock; a slot that is now or past is due. A capped or held
// mail carries the backend's slot, today or not, as `next`.
export function sendState(slot, now = Date.now()) {
  const next = slot ? formatTime(slot, new Date(now)) : "";
  if (capReached.value) return { state: "cap", next };
  if (!slot || !windowOpen(now)) return { state: "held", window: windowHours(), next };
  if (new Date(slot).getTime() - now > SEND_RUN_GRACE_MS) return { state: "at", time: formatTime(slot, new Date(now)) };
  return { state: "due" };
}

// C-31: Send now only pulls `scheduled_at` to the channel clock — a mail already at the clock cannot move earlier.
export const canSendNow = (message) => Boolean(message.scheduled_at) && new Date(message.scheduled_at) > new Date();

// F11: a waiting hand-written mail may leave outside the queue, not twice, and only its author may ask (the service
// refuses others with FORCE_NOT_ALLOWED). A communicator before forced sends names no author (`created_by_id`) and
// answers 200 to a force it ignores, so nothing is offered there.
export const canForce = (message, userId) =>
  Boolean(message?.composed) && !message.forced_at && message.created_by_id != null && message.created_by_id === userId;

const dayKey = (date, timeZone) => date.toLocaleDateString("en-CA", { timeZone }); // "2026-09-15"

// One format for every Leads/notification timestamp: 24 h "HH:MM" in the channel time zone, with "DD.MM" in
// front when the day is not today there; empty for a missing timestamp.
// Lists that compare days (the board) always carry "DD.MM HH:MM", so today and another day read alike.
export function formatDayTime(iso) {
  return iso ? formatTime(iso, new Date(0)) : "";
}

export function formatTime(iso, now = new Date()) {
  if (!iso) return "";
  const timeZone = channelTimeZone.value;
  const date = new Date(iso);
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  const day = dayKey(date, timeZone);
  return day === dayKey(now, timeZone) ? time : `${day.slice(8, 10)}.${day.slice(5, 7)} ${time}`;
}

// A date picker range as text: fixed, so the Polish locale (" do ") never changes what is parsed.
export const RANGE_SEPARATOR = " – ";

// The one date and the one date-time of every Leads screen: the UI locale's short form (what BasicDatePicker shows,
// "13/11/2026" EN, "13.11.2026" PL), on the channel's calendar; empty for a missing or invalid timestamp.
export const formatLeadsDay = (iso) => formatDate(iso, { timeStyle: undefined, timeZone: channelTimeZone.value });
export const formatLeadsDateTime = (iso) => formatDate(iso, { timeZone: channelTimeZone.value });
