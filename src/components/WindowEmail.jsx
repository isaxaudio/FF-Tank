// src/components/WindowEmail.jsx — "Review email" on a show-calendar row that has an AI draft (PR 6). Opens the
// composer pre-filled with the draft, addressed to the contact it was written for (or empty: pick one). Sending
// records the draft as sent and puts a follow-up 4 days out on the calendar; "Not this one" sets the draft aside.
import React, { useState } from "react";
import { btn } from "../tokens.js";
import { Mail, X } from "lucide-react";
import { db } from "../lib/db.js";
import { draftSent, dismissDraft } from "../lib/showCalendar.js";
import EmailComposer from "./EmailComposer.jsx";

export default function WindowEmail({ row, onDone, onError }) {
  const [open, setOpen] = useState(false);
  const [contacts, setContacts] = useState([]);
  const d = row.draft;
  if (!d) return null;
  async function show() {
    try { setContacts(await db.select("contacts", { company_id: `eq.${row.company_id}`, merged_into_id: "is.null", email: "not.is.null", select: "id,name,email,title,company_id", order: "name.asc" }) || []); } catch { setContacts([]); }
    setOpen(true);
  }
  async function sent(r) {
    if (r?.kind !== "sent") return;
    try { await draftSent(row, d, r.message?.to_email || d.contact_email); onDone?.("Sent. Follow-up set for 4 days out."); } catch (e) { onError?.(e.message); }
  }
  async function dismiss() { try { await dismissDraft(d); onDone?.("Draft set aside"); } catch (e) { onError?.(e.message); } }
  return (
    <>
      <button type="button" data-window-email={row.id} onClick={show} title={d.rationale || "AI-drafted email for this window"} style={{ ...btn("primary"), padding: "4px 10px" }}><Mail size={14} strokeWidth={1.5} /> Review email</button>
      <button type="button" data-window-email-dismiss={row.id} onClick={dismiss} title="Set this draft aside" aria-label="Set this draft aside" style={{ ...btn("tertiary"), padding: "4px 6px" }}><X size={14} strokeWidth={1.5} /></button>
      <EmailComposer open={open} onClose={() => setOpen(false)} contacts={contacts} contactId={d.contact_id} companyId={row.company_id} toEmail={d.contact_email} initialSubject={d.subject} initialBody={d.body} onSent={sent} />
    </>
  );
}
