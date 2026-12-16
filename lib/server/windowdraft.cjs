// lib/server/windowdraft.cjs — the prompt and the rules for AI-drafted show-window emails (PR 6). Pure: the Mac mini
// job (scripts/draft-window-emails.mjs) gives it a show-calendar row and the company's contacts and sends the prompt
// to Claude Code on the subscription; nothing here sends anything. A person reviews, edits and sends every draft.

// Who the email should go to: someone at the company with an email who is not unsubscribed, the event owner first.
const RANK = [/event|experience|conference|summit|convention|production/i, /marketing|brand|communications|comms/i, /chief of staff|operations/i, /director|head|vp|vice president|chief/i];
function pickContact(contacts = []) {
  const ok = contacts.filter(c => c.email && !c.merged_into_id && c.marketing_status !== 'unsubscribed' && c.lead_status !== 'unqualified');
  const score = c => { const t = String(c.title || ''); const i = RANK.findIndex(r => r.test(t)); return i === -1 ? RANK.length : i; };
  return ok.sort((a, b) => score(a) - score(b) || String(a.name || '').localeCompare(String(b.name || '')))[0] || null;
}

const SYSTEM = `You write first-touch sales emails for Isaac Gonzalez, founder of Fatfish (Fat Fish Media), a full-service live event production company in Salt Lake City: creative, AV, LED, lighting, staging and show-calling, with its own rental inventory (Clear Lamp AV) and the same senior team on every show.

Write ONE short email from Isaac to the person named, about the show in the input. Rules:
- 70 to 130 words in the body. Plain text. No subject-line tricks, no emojis, no exclamation marks.
- Open with something specific to their show (the show, its city or venue, its timing, the change named in the angle). Never "I hope this finds you well".
- One sentence on why Fatfish fits, using only facts from the input's "proof" list. Never invent clients, numbers or awards. Never name a competitor.
- Make exactly one low-risk offer, the one the input names, in one sentence, and one soft ask (a 15-minute call, or "send me last year's scope").
- If the input has no contact name, greet with "Hi {{first_name}}," exactly, so the sender fills it in.
- Sign off "Isaac" on its own line. No signature block.
- Sound like a founder writing one email by hand, not marketing copy. No "synergy", "elevate", "unforgettable", "seamless", "cutting-edge".
Return only JSON: {"subject": "...", "body": "...", "rationale": "one sentence on the angle you used"}. Subject under 60 characters, lowercase is fine, no clickbait.`;

const OFFER = {
  planning: 'Benchmark bid: send us last year\'s scope and final invoice and we return an itemized benchmark in five business days plus three ideas we would do differently. Or, if they are choosing a venue, a free 48-hour review of the venue contract\'s AV clauses (patch fees, in-house exclusivity) before they sign.',
  debrief: 'Last-year show audit: a 30-minute readout with three cost-neutral upgrades, three savings and one signature-moment idea for next year, free.',
};
const PROOF = [
  'Produces a national university\'s arena commencements in about eight cities a year, plus its summits and all-hands, with one touring crew',
  'Runs multi-city and out-of-state programs for corporate clients in finance, food distribution and higher education',
  'Owns its gear through Clear Lamp AV, so quotes have no rental markup chain',
  'Itemized, not-to-exceed budgets; the person who plans the show calls it',
];

function buildPrompt(row, contact) {
  const w = row.window || {};
  return JSON.stringify({
    to: contact ? { name: contact.name || null, title: contact.title || null } : null,
    company: row.companies?.name || null,
    show: { name: row.name, edition: w.edition || null, month_only: !!w.estimated, venue: row.venue || null, city: row.city || null },
    window: w.state, why_now: w.reason || null,
    angle: row.angle || null,
    offer: OFFER[w.state] || OFFER.planning,
    proof: PROOF,
  }, null, 2);
}

// Claude's answer → { subject, body, rationale }, or throws. Tolerates a fenced block or prose around the JSON.
function parseDraft(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/); if (!m) throw new Error('no JSON in the answer');
  const d = JSON.parse(m[0]);
  const subject = String(d.subject || '').trim(), body = String(d.body || '').trim();
  if (!subject || !body) throw new Error('subject or body missing');
  if (subject.length > 90) throw new Error('subject too long');
  const words = body.split(/\s+/).length; if (words < 40 || words > 220) throw new Error(`body is ${words} words`);
  return { subject, body, rationale: String(d.rationale || '').trim().slice(0, 400) || null };
}

module.exports = { pickContact, SYSTEM, OFFER, PROOF, buildPrompt, parseDraft };
