// src/screens/ShowCalendar.jsx — Deals → Show calendar (/deals/calendar). Target accounts' recurring shows with the
// outreach window each one is in (src/lib/showCalendar.js): planning, debrief, hold or not yet. "Needs action" is
// an event in a planning or debrief window that nobody is working (no open deal on it, no open calendar task).
// A person creates the task or the deal from the row; nothing is sent from here.
import React, { useEffect, useMemo, useState } from "react";
import { c as TC, t as TT, pill, btn, tile, inputStyle } from "../tokens.js";
import { Plus, CalendarDays, Check, Building2 } from "lucide-react";
import { loadCalendar, createWindowTask, saveEvent, updateEvent, WINDOW_LABEL, WINDOW_TONE, EVENT_STATUSES, EVENT_STATUS_LABEL, BUDGET_TIERS, BUDGET_LABEL, INCUMBENTS, MONTHS } from "../lib/showCalendar.js";
import { STAGE_LABEL } from "../lib/deals.js";
import { fmtDay } from "../lib/time.js";
import { useIsPhone } from "../lib/viewport.js";
import CompanyPicker from "../components/CompanyPicker.jsx";
import WindowEmail from "../components/WindowEmail.jsx";

const FILTERS = [["action", "Needs action"], ["open", "Window open"], ["hold", "Hold"], ["all", "All shows"]];
const label = { ...TT.label, marginBottom: 6, display: "block" };

export default function ShowCalendar({ onNavigate, onCreated, NewDealForm }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("action");
  const [incumbent, setIncumbent] = useState("all");
  const [busy, setBusy] = useState(null);
  const [creating, setCreating] = useState(null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState("");
  const phone = useIsPhone();

  const load = async () => { setErr(""); try { setData(await loadCalendar()); } catch (e) { setErr(e.message); } };
  useEffect(() => { Promise.resolve().then(load); }, []);
  const flash = m => { setToast(m); setTimeout(() => setToast(""), 3500); };
  async function act(id, fn, msg) { setBusy(id); setErr(""); try { await fn(); if (msg) flash(msg); await load(); } catch (e) { setErr(e.message); } setBusy(null); }

  const rows = useMemo(() => data?.rows || [], [data]);
  const incumbents = useMemo(() => [...new Set(rows.map(r => r.incumbent || r.companies?.incumbent).filter(Boolean))].sort(), [rows]);
  const shown = rows.filter(r => {
    if (incumbent !== "all" && (r.incumbent || r.companies?.incumbent) !== incumbent) return false;
    if (filter === "action") return r.needsAction;
    if (filter === "open") return r.window.state === "planning" || r.window.state === "debrief";
    if (filter === "hold") return r.window.state === "hold";
    return true;
  });
  const n = { action: rows.filter(r => r.needsAction).length, open: rows.filter(r => ["planning", "debrief"].includes(r.window.state)).length, hold: rows.filter(r => r.window.state === "hold").length, all: rows.length };

  return (
    <div data-show-calendar style={{ flex: 1, overflowY: "auto", padding: phone ? "12px 16px 90px" : "16px 24px 40px", maxWidth: 1180 }}>
      <div style={{ ...TT.body2, color: TC.sub, maxWidth: 820 }}>
        Planning window: 6–16 months before a show, pitch a benchmark bid or a venue AV terms review. Debrief window: 1–6 weeks after, congratulate and offer the last-year show audit. Hold: the 8 weeks before a show.
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
        <div role="tablist" aria-label="Which shows" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{FILTERS.map(([id, l]) => <button type="button" role="tab" key={id} aria-selected={filter === id} data-calendar-filter={id} onClick={() => setFilter(id)} style={{ ...pill(filter === id ? "ink" : "outline"), cursor: "pointer", padding: "3px 10px" }}>{l} {n[id]}</button>)}</div>
        <select aria-label="Incumbent" value={incumbent} onChange={e => setIncumbent(e.target.value)} style={inputStyle({ width: 170, padding: "3px 8px" })}><option value="all">Any incumbent</option>{incumbents.map(i => <option key={i}>{i}</option>)}</select>
        <button type="button" data-add-show onClick={() => setAdding(a => !a)} style={{ ...btn("secondary"), padding: "4px 10px", marginLeft: "auto" }}><Plus size={14} strokeWidth={1.5} /> Show</button>
      </div>
      {err && <div style={{ ...pill("rust"), marginTop: 10 }}>{err}</div>}
      {toast && <div role="status" style={{ ...pill("evergreen"), marginTop: 10 }}>{toast}</div>}
      {adding && <AddShow onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); flash("Show added"); load(); }} setErr={setErr} />}

      {!data && !err && <div style={{ ...TT.body2, color: TC.muted, marginTop: 16 }}>Loading…</div>}
      {data && shown.length === 0 && <div style={{ ...tile({ marginTop: 14 }), ...TT.body2, color: TC.muted }}>{rows.length === 0 ? "No shows yet. Add a target account's flagship event, or run scripts/import-show-calendar.mjs." : filter === "action" ? "Every open window is being worked: each has a deal or a task." : "No show matches."}</div>}

      <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
        {shown.map(r => {
          const co = r.companies || {}; const w = r.window; const inc = r.incumbent || co.incumbent;
          return (
            <div key={r.id} data-show-row={r.id} style={{ ...tile(), display: "grid", gap: 6 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <button type="button" className="ff-linkbtn" onClick={() => onNavigate?.("companies", { companyId: r.company_id })} style={{ ...TT.body2Med, color: TC.ink }}><Building2 size={13} strokeWidth={1.5} style={{ verticalAlign: -2 }} /> {co.name || "Company"}</button>
                <span style={{ ...TT.body2, color: TC.sub }}>{r.name}</span>
                <span data-window={w.state} style={pill(WINDOW_TONE[w.state])}>{WINDOW_LABEL[w.state]}</span>
                {r.needsAction && <span style={pill("rust")}>needs action</span>}
                {r.est_budget_tier && <span style={pill("outline")}>{BUDGET_LABEL[r.est_budget_tier]}</span>}
                {inc && <span style={{ ...TT.caption, color: TC.muted }}>incumbent <b style={{ fontWeight: 450, color: TC.ink }}>{inc}</b></span>}
                <select aria-label="Status" value={r.status} disabled={busy === r.id} onChange={e => act(r.id, () => updateEvent(r.id, { status: e.target.value }))} style={inputStyle({ width: 120, padding: "1px 6px", fontSize: 13, marginLeft: "auto" })}>{EVENT_STATUSES.map(s => <option key={s} value={s}>{EVENT_STATUS_LABEL[s]}</option>)}</select>
              </div>
              <div style={{ ...TT.caption, color: TC.muted, display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span><CalendarDays size={12} strokeWidth={1.5} style={{ verticalAlign: -2 }} /> {w.edition ? `${w.state === "debrief" ? "last" : "edition"} ${fmtDay(w.edition, { year: "always" })}${w.estimated ? " (month only)" : ""}` : "no date"}</span>
                {(r.venue || r.city) && <span>{[r.venue, r.city].filter(Boolean).join(", ")}</span>}
                <span>{w.reason}</span>
              </div>
              {r.angle && <div style={{ ...TT.caption, color: TC.sub }}><b style={{ fontWeight: 450 }}>Angle:</b> {r.angle}</div>}
              {r.decision_titles && <div style={{ ...TT.caption, color: TC.muted }}><b style={{ fontWeight: 450 }}>Who decides:</b> {r.decision_titles}</div>}
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                {r.deal && <button type="button" className="ff-linkbtn" onClick={() => onNavigate?.("deals", { dealId: r.deal.id })} style={{ ...TT.caption, color: TC.link }}>Deal: {r.deal.name} · {STAGE_LABEL[r.deal.stage]}</button>}
                {r.task && <span style={{ ...TT.caption, color: TC.sub }}><Check size={12} strokeWidth={1.5} style={{ verticalAlign: -2 }} /> Task: {r.task.title}{r.task.due_date ? ` · due ${fmtDay(r.task.due_date)}` : ""}</span>}
                {r.draft && <span style={{ ...TT.caption, color: TC.sub }}>Email drafted{r.draft.contact_name ? ` to ${r.draft.contact_name}` : ", no contact named yet"}</span>}
                <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                  {r.needsAction && <WindowEmail row={r} onDone={m => { flash(m); load(); }} onError={setErr} />}
                  {r.needsAction && <button type="button" data-window-task={r.id} disabled={busy === r.id} onClick={() => act(r.id, () => createWindowTask(r), "Task created for today")} style={{ ...btn(r.draft ? "secondary" : "primary"), padding: "4px 10px" }}><Plus size={14} strokeWidth={1.5} /> Task</button>}
                  {!r.deal && NewDealForm && <button type="button" data-window-deal={r.id} onClick={() => setCreating(creating === r.id ? null : r.id)} style={{ ...btn("secondary"), padding: "4px 10px" }}><Plus size={14} strokeWidth={1.5} /> Deal</button>}
                </div>
              </div>
              {creating === r.id && NewDealForm && (
                <NewDealForm compact company={{ id: r.company_id, name: co.name, lifecycle_stage: co.lifecycle_stage }}
                  preset={{ name: `${r.name} ${String(w.edition || "").slice(0, 4)}`.trim(), expected_event_date: w.state === "debrief" ? "" : w.edition || "", venue: r.venue || "", city: r.city || "", source: "other", source_detail: `Show calendar · incumbent ${inc || "unknown"}`, entry_offer: w.state === "debrief" ? "show_audit" : "benchmark_bid", flagship_event_id: r.id }}
                  onDone={async d => { setCreating(null); await updateEvent(r.id, { status: "pursuing" }).catch(() => {}); onCreated?.(); onNavigate?.("deals", { dealId: d.id }); }} onCancel={() => setCreating(null)} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AddShow({ onCancel, onSaved, setErr }) {
  const [company, setCompany] = useState(null);
  const [f, setF] = useState({ name: "", typical_month: "", next_date: "", venue: "", city: "", incumbent: "", est_budget_tier: "", angle: "" });
  const [busy, setBusy] = useState(false);
  const set = k => e => setF(s => ({ ...s, [k]: e.target.value }));
  async function save(e) {
    e.preventDefault(); if (!company || !f.name.trim() || busy) return; setBusy(true);
    try { await saveEvent({ ...f, company_id: company.id, typical_month: f.typical_month || (f.next_date ? Number(f.next_date.slice(5, 7)) : null) }); onSaved(); } catch (e2) { setErr(e2.message); }
    setBusy(false);
  }
  const field = (k, l, props = {}) => <label style={{ display: "block" }}><span style={label}>{l}</span><input style={inputStyle()} value={f[k]} onChange={set(k)} {...props} /></label>;
  return (
    <form onSubmit={save} data-add-show-form style={{ ...tile({ marginTop: 12 }), display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
      <div style={{ gridColumn: "1 / -1" }}><span style={label}>Company</span><CompanyPicker value={company} onChange={setCompany} source="show_calendar" /></div>
      {field("name", "Show", { required: true, placeholder: "e.g. Annual convention" })}
      <label style={{ display: "block" }}><span style={label}>Typical month</span><select style={inputStyle()} value={f.typical_month} onChange={set("typical_month")}><option value="">—</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>
      {field("next_date", "Next date (if known)", { type: "date" })}
      {field("venue", "Venue")}
      {field("city", "City")}
      <label style={{ display: "block" }}><span style={label}>Incumbent</span><input list="ff-incumbents" style={inputStyle()} value={f.incumbent} onChange={set("incumbent")} placeholder="who produces it now" /><datalist id="ff-incumbents">{INCUMBENTS.map(i => <option key={i} value={i} />)}</datalist></label>
      <label style={{ display: "block" }}><span style={label}>Budget</span><select style={inputStyle()} value={f.est_budget_tier} onChange={set("est_budget_tier")}><option value="">—</option>{BUDGET_TIERS.map(b => <option key={b} value={b}>{BUDGET_LABEL[b]}</option>)}</select></label>
      <div style={{ gridColumn: "1 / -1" }}>{field("angle", "Angle", { placeholder: "Why Fatfish could win it" })}</div>
      <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8 }}>
        <button type="submit" disabled={busy || !company || !f.name.trim()} style={btn("primary")}>{busy ? "Saving…" : "Add show"}</button>
        <button type="button" onClick={onCancel} style={btn("secondary")}>Cancel</button>
      </div>
    </form>
  );
}
