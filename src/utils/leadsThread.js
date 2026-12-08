// A timeline entry that is a mail: our message or a reply (an older backend names no kind). Other kinds (F4: an
// escalation, `direction` "") are events of the thread, never a subject or a bubble.
const MAIL_KINDS = ["message", "reply"];
export const isMailEntry = (entry) => !entry.kind || MAIL_KINDS.includes(entry.kind);

// A thread's subject: its first outbound mail, else its first mail (a thread that starts with a reply).
export function threadSubject(timeline = []) {
  const mails = timeline.filter(isMailEntry);
  return (mails.find((entry) => entry.direction === "out") || mails[0])?.subject || "";
}

// Messages waiting for the send beat that belong to one thread.
export function waitingOf(waiting, threadId) {
  return waiting.filter((message) => message.thread?.id === threadId);
}

// A reply's quoted history starts at its first "> " line (with the "On … wrote:" line in front of it, when there is
// one); `own` is what the sender wrote, `quoted` the history a phone keeps folded.
export function splitQuote(text = "") {
  const lines = (text || "").split("\n");
  let start = lines.findIndex((line) => line.trimStart().startsWith(">"));
  if (start < 0) return { own: text || "", quoted: "" };
  if (start > 0 && /:\s*$/.test(lines[start - 1])) start -= 1;
  return { own: lines.slice(0, start).join("\n").trimEnd(), quoted: lines.slice(start).join("\n") };
}

// Who a thread writes to, in words: the name, else the address.
export const contactOf = (thread) => thread?.recipient_name || thread?.recipient_email || "";
