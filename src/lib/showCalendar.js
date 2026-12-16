// src/lib/showCalendar.js — the takeaway plan's show calendar (PR 5, migration 016). A target account's recurring
// shows (flagship_events) give two moments to reach out, from the sales research behind the plan:
//   planning  6–16 months before an edition: pitch the benchmark bid or the venue AV terms review (the research
//             says 9–15; widened so an 8-month-out show and a pitch for the edition after next both count);
//   debrief   1–6 weeks after the last edition: congratulate, make one observation, offer the last-year show audit;
//   hold      the 8 weeks before a show: they are in show mode, wait for the debrief.
// Nothing is scheduled or sent from here: a person creates the task or the deal. An event with an open deal or an
// open task from the calendar is being worked and drops out of "needs action".
// Pure functions (editionsOf, windowOf, buildCalendar) take `today` so they can be tested; the rest fetch.
import { db } from "./db.js";
import { auth } from "./auth.js";
import { today as todayIn, shiftDay, shiftMonths, daysBetween } from "./time.js";
import { createTask } from "./tasks.js";
import { OPEN_STAGES } from "./deals.js";

export const WINDOW = { planningFrom: 480, planningTo: 180, debriefFrom: 7, debriefTo: 42, holdDays: 56 };
export const WINDOW_LABEL = { planning: "Planning window", debrief: "Debrief window", hold: "Hold: show soon", later: "Not yet", unknown: "No date" };
export const WINDOW_TONE = { planning: "ocean", debrief: "evergreen", hold: "ember", later: "sand", unknown: "sand" };
export const EVENT_STATUSES = ["watch", "pursuing", "won", "skip"];
export const EVENT_STATUS_LABEL = { watch: "Watching", pursuing: "Pursuing", won: "Won", skip: "Skip" };
export const BUDGET_TIERS = ["under_50k", "50k_250k", "250k_1m", "1m_plus"];
export const BUDGET_LABEL = { under_50k: "< $50K", "50k_250k": "$50–250K", "250k_1m": "$250K–1M", "1m_plus": "$1M+" };
export const INCUMBENTS = ["Cornerstone", "WEBB", "Encore", "In-house", "National agency", "Fatfish", "Unknown"];
// The low-risk first step that opens a deal (deals.entry_offer).
export const ENTRY_OFFERS = ["terms_review", "show_audit", "benchmark_bid", "wedge_event", "first_show"];
export const ENTRY_OFFER_LABEL = { terms_review: "Venue AV terms review", show_audit: "Last-year show audit", benchmark_bid: "Benchmark bid", wedge_event: "Wedge event", first_show: "First-show guarantee" };
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TASK_MARK = "Show calendar:";

const pad = n => String(n).padStart(2, "0");

// The editions around today: the last one (on or before today) and the next two. A known next_date anchors the
// series and repeats yearly; otherwise the 15th of the typical month stands in. No date and no month → null.
export function editionsOf(ev, today) {
  let anchor = ev.next_date ? String(ev.next_date).slice(0, 10) : ev.typical_month ? `${today.slice(0, 4)}-${pad(ev.typical_month)}-15` : null;
  if (!anchor) return null;
  while (anchor < today) anchor = shiftMonths(anchor, 12);
  while (shiftMonths(anchor, -12) >= today) anchor = shiftMonths(anchor, -12);
  return { last: shiftMonths(anchor, -12), next: anchor, after: shiftMonths(anchor, 12), estimated: !ev.next_date };
}

// Where today sits for one event. Hold beats everything (they are mid-production); the debrief follows the last
// edition; planning looks at the next and the one after (a show three months out is already decided, so the pitch
// is for the edition after it).
export function windowOf(ev, today) {
  const e = editionsOf(ev, today);
  if (!e) return { state: "unknown", reason: "Add the month or the next date to place this show" };
  const toNext = daysBetween(today, e.next), sinceLast = daysBetween(e.last, today);
  if (toNext <= WINDOW.holdDays) return { state: "hold", edition: e.next, from: shiftDay(e.next, -WINDOW.holdDays), to: e.next, estimated: e.estimated, reason: `Show in ${toNext} days; reach out in the debrief window after it` };
  if (sinceLast >= WINDOW.debriefFrom && sinceLast <= WINDOW.debriefTo) return { state: "debrief", edition: e.last, from: shiftDay(e.last, WINDOW.debriefFrom), to: shiftDay(e.last, WINDOW.debriefTo), estimated: e.estimated, reason: `${sinceLast} days since the last show; offer the last-year show audit` };
  for (const ed of [e.next, e.after]) {
    const d = daysBetween(today, ed);
    if (d >= WINDOW.planningTo && d <= WINDOW.planningFrom) return { state: "planning", edition: ed, from: shiftDay(ed, -WINDOW.planningFrom), to: shiftDay(ed, -WINDOW.planningTo), estimated: e.estimated, reason: `Planning for the ${ed.slice(0, 7)} edition; pitch the benchmark bid or the venue AV terms review` };
  }
  const opens = [shiftDay(e.last, WINDOW.debriefFrom), shiftDay(e.next, -WINDOW.planningFrom), shiftDay(e.after, -WINDOW.planningFrom)].filter(d => d > today).sort()[0];
  return { state: "later", edition: e.next, opens, estimated: e.estimated, reason: `Next window opens ${opens}` };
}

const isCalendarTask = (t, ev) => String(t.notes || "").includes(`${TASK_MARK} ${ev.id}`);

// One row per event with its window, the open deal or calendar task working it, and whether it needs action.
export function buildCalendar({ events = [], deals = [], tasks = [], today }) {
  const rows = events.map(ev => {
    const w = windowOf(ev, today);
    const deal = deals.find(d => OPEN_STAGES.includes(d.stage) && d.flagship_event_id === ev.id) || null;
    const task = tasks.find(t => !t.completed_at && isCalendarTask(t, ev)) || null;
    const closed = ev.status === "won" || ev.status === "skip";
    const needsAction = !closed && (w.state === "planning" || w.state === "debrief") && !deal && !task;
    return { ...ev, window: w, deal, task, needsAction };
  });
  const rank = r => (r.needsAction ? 0 : r.window.state === "planning" || r.window.state === "debrief" ? 1 : r.window.state === "hold" ? 2 : r.window.state === "later" ? 3 : 4);
  const at = r => r.window.edition || r.window.opens || "9999";
  return rows.sort((a, b) => rank(a) - rank(b) || at(a).localeCompare(at(b)) || String(a.companies?.name || "").localeCompare(String(b.companies?.name || "")));
}

// The task a window suggests. The mark in notes ties it to the event so the calendar knows it is being worked.
export function suggestedTask(row, today) {
  const co = row.companies?.name || "";
  const title = row.window.state === "debrief" ? `Debrief outreach to ${co}: congratulate on ${row.name}, offer the last-year show audit`
    : `Planning outreach to ${co}: benchmark bid or venue AV terms review for ${row.name} ${String(row.window.edition || "").slice(0, 4)}`.trim();
  return { title, due_date: today, company_id: row.company_id, notes: `${TASK_MARK} ${row.id}\n${row.window.reason}${row.angle ? `\nAngle: ${row.angle}` : ""}` };
}

// ---- data -----------------------------------------------------------------------------------------------------
export async function loadCalendar(now = Date.now()) {
  const today = todayIn(now);
  const [events, deals, tasks, drafts] = await Promise.all([
    db.selectAll("flagship_events", { select: "*,companies(id,name,owner,tier,lifecycle_stage,incumbent)", order: "typical_month.asc.nullslast" }),
    db.selectAll("deals", { stage: `in.(${OPEN_STAGES.join(",")})`, flagship_event_id: "not.is.null", select: "id,name,stage,company_id,flagship_event_id,entry_offer,owner" }),
    db.selectAll("tasks", { kind: "eq.crm", completed_at: "is.null", notes: `like.*${TASK_MARK}*`, select: "id,title,company_id,notes,due_date,owner,completed_at" }),
    db.selectAll("outreach_drafts", { flagship_event_id: "not.is.null", status: "eq.draft", dismissed_at: "is.null", select: "id,flagship_event_id,window_edition,contact_id,contact_name,contact_email,subject,body,rationale" }).catch(() => []),
  ]);
  const rows = buildCalendar({ events: events || [], deals: deals || [], tasks: tasks || [], today });
  const byKey = new Map((drafts || []).map(d => [`${d.flagship_event_id}|${d.window_edition}`, d]));
  for (const r of rows) r.draft = byKey.get(`${r.id}|${r.window.edition}`) || null;
  return { today, rows };
}

export function createWindowTask(row, today = todayIn()) {
  return createTask(suggestedTask(row, today));
}

// An AI draft (scripts/draft-window-emails.mjs) was sent from the composer: record it, and put a follow-up on the
// calendar 4 days out, so the show stays worked and the second touch is not forgotten.
export async function draftSent(row, draft, to, today = todayIn()) {
  await db.update("outreach_drafts", draft.id, { status: "sent", sent_at: new Date().toISOString(), sent_via: "gmail", contact_email: to || draft.contact_email || null });
  const who = draft.contact_name || to || row.companies?.name || "them";
  return createTask({ title: `Follow up with ${who} about ${row.name}`, due_date: shiftDay(today, 4), company_id: row.company_id, contact_id: draft.contact_id || null, notes: `${TASK_MARK} ${row.id}\nFirst email sent ${today}: "${draft.subject}"` });
}
export const dismissDraft = draft => db.update("outreach_drafts", draft.id, { dismissed_at: new Date().toISOString() });

const me = () => auth.user()?.email || null;
const clean = v => (v === "" || v === undefined ? null : v);
export async function saveEvent(ev) {
  const row = { company_id: ev.company_id, name: String(ev.name || "").trim(), typical_month: ev.typical_month ? Number(ev.typical_month) : null, next_date: clean(ev.next_date), venue: clean(ev.venue), city: clean(ev.city),
    attendance: ev.attendance ? Number(ev.attendance) : null, est_budget_tier: clean(ev.est_budget_tier), incumbent: clean(ev.incumbent), decision_titles: clean(ev.decision_titles), angle: clean(ev.angle),
    status: ev.status || "watch", notes: clean(ev.notes), updated_at: new Date().toISOString() };
  if (ev.id) return (await db.update("flagship_events", ev.id, row))[0];
  return (await db.insert("flagship_events", { ...row, source: ev.source || "manual", source_detail: clean(ev.source_detail), created_by: me() }))[0];
}
export const updateEvent = (id, patch) => db.update("flagship_events", id, { ...patch, updated_at: new Date().toISOString() }).then(r => r[0]);
export const deleteEvent = id => db.delete("flagship_events", id);
export const eventsForCompany = company_id => db.select("flagship_events", { company_id: `eq.${company_id}`, select: "*", order: "typical_month.asc.nullslast" });
