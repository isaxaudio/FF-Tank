// src/lib/scorecard.js — this week's sales scorecard on Today (PR 6). The targets are the weekly numbers from the
// sales plan (25 personal emails, 3 meetings, 1 proposal, 1 offer delivered): leading measures a person controls,
// counted Monday to Sunday in the business time zone. "Mine" counts what the signed-in person did; "everyone" all.
// Personal email = one-to-one email sent through FF Tank (not a sequence step, not a campaign).
import { db } from "./db.js";
import { today as todayIn, shiftDay, wallToIso } from "./time.js";

export const TARGETS = { emails: 25, meetings: 3, deals: 2, proposals: 1, offers: 1 };
export const LABEL = { emails: "Personal emails", meetings: "Meetings", deals: "New deals", proposals: "Proposals", offers: "Offers delivered", inquiries: "Website inquiries" };

// Monday of the week `day` falls in.
export function weekOf(day) {
  const [y, m, d] = day.split("-").map(Number); const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();   // 0 Sunday
  const start = shiftDay(day, -((dow + 6) % 7)); return { start, end: shiftDay(start, 7) };
}

// Rows → counts. Each list is already limited to the week (and, for "mine", to the person) by the loader.
export function tally({ emails = [], meetings = [], deals = [], stages = [], offers = [], inquiries = [], answered = 0 } = {}) {
  const c = {
    emails: emails.filter(e => e.status === "sent" && !e.sequence_step_id && !e.campaign_id).length,
    meetings: meetings.length,
    deals: deals.length,
    proposals: new Set(stages.filter(s => s.to_stage === "proposal").map(s => s.deal_id)).size,
    offers: offers.length,
    inquiries: inquiries.length,
  };
  const rows = Object.keys(TARGETS).map(k => ({ key: k, label: LABEL[k], value: c[k], target: TARGETS[k], met: c[k] >= TARGETS[k] }));
  rows.push({ key: "inquiries", label: LABEL.inquiries, value: c.inquiries, target: null, detail: c.inquiries ? `${answered} answered` : null });
  return { counts: c, rows };
}

export async function loadScorecard({ scope = "mine", me = null, now = Date.now() } = {}) {
  const { start, end } = weekOf(todayIn(now));
  const from = wallToIso(start), to = wallToIso(end);
  const mine = scope !== "everyone" && me;
  const range = col => ({ [col]: `gte.${from}`, and: `(${col}.lt.${to})` });
  const [emails, meetings, deals, stages, offers, inquiries, answered] = await Promise.all([
    db.selectAll("email_messages", { ...range("sent_at"), ...(mine ? { sent_by: `eq.${me}` } : {}), select: "id,status,sequence_step_id,campaign_id" }),
    db.selectAll("activities", { type: "eq.meeting", ...range("occurred_at"), ...(mine ? { actor: `eq.${me}` } : {}), select: "id" }),
    db.selectAll("deals", { ...range("created_at"), ...(mine ? { created_by: `eq.${me}` } : {}), select: "id" }),
    db.selectAll("deal_stage_history", { to_stage: "eq.proposal", ...range("changed_at"), ...(mine ? { changed_by: `eq.${me}` } : {}), select: "deal_id,to_stage" }),
    db.selectAll("deals", { offer_delivered_at: `gte.${start}`, and: `(offer_delivered_at.lt.${end})`, ...(mine ? { owner: `eq.${me}` } : {}), select: "id" }),
    db.selectAll("activities", { type: "eq.form_submission", "metadata->>kind": "eq.inquiry", ...range("occurred_at"), select: "id" }),
    db.count("tasks", { agent: "eq.webflow", completed_at: "not.is.null", ...range("created_at") }),
  ]);
  return { start, ...tally({ emails, meetings, deals, stages, offers, inquiries, answered: answered || 0 }) };
}
