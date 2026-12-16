// src/screens/Home.jsx — the simple home screen (src/lib/simple.js). One short list for the day and four big
// doors: send an email, add people, see leads, find someone. Every number is read live from the database; the
// three checkmarks are a person's own ticks, kept per day in this browser. The full day view (replies, promises,
// decisions) is still one click away.
import React, { useEffect, useState } from "react";
import { c as TC, t as TT, btn, families } from "../tokens.js";
import { Mail, UserPlus, Sparkles, Search, Check, ArrowRight, Repeat } from "lucide-react";
import { db } from "../lib/db.js";
import { auth } from "../lib/auth.js";
import { today as todayStr } from "../lib/tasks.js";
import { fmtDay, businessZone } from "../lib/time.js";
import { loadThree, saveThree } from "../lib/simple.js";
import { useIsPhone } from "../lib/viewport.js";

const n = v => (v == null ? "…" : Number(v).toLocaleString());
const cut = (s, len) => { s = String(s || "").trim(); return s.length > len ? s.slice(0, len - 1).trimEnd() + "…" : s; };

export default function Home({ onNavigate, onSearch, onFullDay }) {
  const phone = useIsPhone();
  const day = todayStr();
  const [d, setD] = useState({});
  const [done, setDone] = useState(() => loadThree(day));
  useEffect(() => {
    let on = true;
    const put = patch => { if (on) setD(x => ({ ...x, ...patch })); };
    db.count("contacts", { marketing_status: "eq.subscribed" }).then(v => put({ subscribed: v })).catch(() => put({ subscribed: 0 }));
    db.count("contacts", {}).then(v => put({ people: v })).catch(() => put({ people: 0 }));
    db.count("opportunities", { status: "eq.new", overall_score: "gte.8" }).then(v => put({ leads: v })).catch(() => put({ leads: 0 }));
    db.count("companies", { lifecycle_stage: "eq.former" }).then(v => put({ former: v })).catch(() => put({ former: null }));
    db.select("opportunities", { status: "eq.new", overall_score: "gte.8", select: "id,title,company,why_this_matters,overall_score", order: "overall_score.desc.nullslast,created_at.desc", limit: 1 })
      .then(r => put({ lead: (r || [])[0] || null })).catch(() => put({ lead: null }));
    db.select("campaign_emails", { status: "in.(draft,approved,scheduled)", select: "id,name,status,scheduled_at,campaign_id,campaigns(name,status)", order: "scheduled_at.asc.nullslast,updated_at.desc", limit: 50 })
      .then(r => put({ emails: (r || []).filter(e => e.campaigns?.status !== "done") })).catch(() => put({ emails: [] }));
    return () => { on = false; };
  }, []);

  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: businessZone() }));
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const first = (auth.user()?.email || "").split("@")[0].split(/[._]/)[0];
  const name = first ? first[0].toUpperCase() + first.slice(1) : "there";

  const emails = d.emails || [];
  const nextUp = emails.find(e => e.scheduled_at) || emails[0];
  const drafts = emails.filter(e => e.status === "draft").length;
  const three = [
    { key: "lead", icon: Sparkles, title: "Reach out to one new lead",
      text: d.lead ? `${d.lead.company || cut(d.lead.title, 60)}: ${cut(d.lead.why_this_matters, 120)}` : d.lead === null ? "No hot lead right now. The scout adds new ones each week." : "Loading…",
      action: "Open the lead", go: () => onNavigate("outreach", { tab: "handoff" }) },
    { key: "client", icon: Repeat, title: "Check in with one past client",
      text: d.former ? `${n(d.former)} past clients have not booked in over a year. Pick one and say hello.` : "Pick a past client whose show is coming around again and say hello.",
      action: "See who is due", go: () => onNavigate("deals", { rebooking: true }) },
    { key: "email", icon: Mail, title: "Look at the next email",
      text: d.emails == null ? "Loading…" : nextUp ? `${drafts ? `${drafts} draft${drafts === 1 ? "" : "s"} waiting. ` : ""}Next up: ${nextUp.name}${nextUp.scheduled_at ? `, set for ${fmtDay(String(nextUp.scheduled_at).slice(0, 10))}` : ""}.` : "Nothing is waiting. Start a new email when you are ready.",
      action: "Open emails", go: () => onNavigate("outreach", { tab: "campaigns" }) },
  ];
  const doneCount = three.filter(t => done[t.key]).length;
  const tick = key => { const next = { ...done, [key]: !done[key] }; setDone(next); saveThree(day, next); };

  const doors = [
    { key: "emails", tone: "ocean", icon: Mail, title: "Send an email", text: "Newsletters and show invites.", stat: d.subscribed, statLabel: "on the newsletter list", go: () => onNavigate("outreach", { tab: "campaigns" }) },
    { key: "people", tone: "evergreen", icon: UserPlus, title: "Add people", text: "Paste a list or upload a file.", stat: d.people, statLabel: "people saved", go: () => onNavigate("people", { import: true }) },
    { key: "leads", tone: "iris", icon: Sparkles, title: "See new leads", text: "One at a time, best first.", stat: d.leads, statLabel: "hot leads waiting", go: () => onNavigate("outreach", { tab: "handoff" }) },
    { key: "find", tone: "ember", icon: Search, title: "Find someone", text: "Any person, company or deal.", stat: null, statLabel: "press / anywhere", go: () => onSearch?.() },
  ];
  const pad = phone ? 16 : 32;

  return (
    <div data-home style={{ flex: 1, overflowY: "auto", background: TC.bg }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: `${phone ? 20 : 36}px ${pad}px 48px` }}>
        <h1 style={{ fontSize: phone ? 26 : 34, lineHeight: 1.15, fontWeight: 450, letterSpacing: "-0.02em", color: TC.ink, margin: 0 }}>{greet}, {name}.</h1>
        <div style={{ fontSize: 15, lineHeight: "22px", color: TC.sub, marginTop: 6 }}>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", timeZone: businessZone() })}. Three things today, then you are done here.</div>

        <section aria-label="Today's three" style={{ background: TC.card, border: `1px solid ${TC.line}`, borderRadius: 16, marginTop: 24, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 20px 12px" }}>
            <div style={{ fontSize: 16, fontWeight: 550, color: TC.ink }}>Today's three</div>
            <div data-three-count style={{ marginLeft: "auto", fontSize: 13, color: doneCount === 3 ? TC.positiveInk : TC.sub, fontWeight: 450 }}>{doneCount === 3 ? "All three done. Nice work." : `${doneCount} of 3 done`}</div>
          </div>
          <div aria-hidden style={{ height: 4, background: TC.barTrack, margin: "0 20px", borderRadius: 4, overflow: "hidden" }}><div style={{ height: "100%", width: `${(doneCount / 3) * 100}%`, background: TC.positive, borderRadius: 4, transition: "width 300ms ease" }} /></div>
          <div style={{ padding: "6px 8px 8px" }}>
            {three.map(t => { const on = !!done[t.key]; return (
              <div key={t.key} data-three={t.key} style={{ display: "flex", alignItems: phone ? "flex-start" : "center", gap: 14, padding: "12px", borderRadius: 12, flexWrap: phone ? "wrap" : "nowrap" }}>
                <button type="button" role="checkbox" aria-checked={on} aria-label={`${t.title}: ${on ? "done" : "not done"}`} onClick={() => tick(t.key)}
                  style={{ width: 28, height: 28, flexShrink: 0, borderRadius: 999, border: `2px solid ${on ? TC.positive : TC.lineStrong}`, background: on ? TC.positive : "transparent", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, transition: "background 150ms ease, border-color 150ms ease" }}>
                  {on && <Check size={16} strokeWidth={2.5} />}
                </button>
                <div style={{ flex: 1, minWidth: phone ? "70%" : 0 }}>
                  <div style={{ fontSize: 15, lineHeight: "22px", fontWeight: 450, color: on ? TC.muted : TC.ink, textDecoration: on ? "line-through" : "none" }}>{t.title}</div>
                  <div style={{ fontSize: 13, lineHeight: "20px", color: TC.sub }}>{t.text}</div>
                </div>
                <button type="button" onClick={t.go} style={{ ...btn("secondary"), flexShrink: 0, marginLeft: phone ? 42 : 0 }}>{t.action} <ArrowRight size={14} strokeWidth={1.5} /></button>
              </div>
            ); })}
          </div>
        </section>

        <div style={{ display: "grid", gridTemplateColumns: phone ? "1fr 1fr" : "repeat(4, 1fr)", gap: phone ? 10 : 16, marginTop: 20 }}>
          {doors.map(x => { const f = families[x.tone]; const Icon = x.icon; return (
            <button type="button" key={x.key} data-door={x.key} onClick={x.go} className="ff-door"
              style={{ textAlign: "left", fontFamily: "inherit", cursor: "pointer", background: f[10], border: `1px solid ${f[20]}`, borderRadius: 16, padding: phone ? 14 : 20, display: "flex", flexDirection: "column", gap: 6, minHeight: phone ? 150 : 188, color: TC.ink }}>
              <span style={{ width: 40, height: 40, borderRadius: 12, background: f[20], color: f[70], display: "flex", alignItems: "center", justifyContent: "center" }}><Icon size={20} strokeWidth={1.75} /></span>
              <span style={{ fontSize: phone ? 16 : 18, lineHeight: 1.25, fontWeight: 550, marginTop: 8 }}>{x.title}</span>
              <span style={{ fontSize: 13, lineHeight: "19px", color: f[70] }}>{x.text}</span>
              <span style={{ marginTop: "auto", paddingTop: 10, display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                {x.stat !== null && <b style={{ fontSize: 22, fontWeight: 550, letterSpacing: "-0.02em" }}>{n(x.stat)}</b>}
                <span style={{ fontSize: 12, color: f[70] }}>{x.statLabel}</span>
              </span>
            </button>
          ); })}
        </div>

        <div style={{ marginTop: 20, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" data-full-day onClick={onFullDay} style={{ ...btn("tertiary"), color: TC.sub, fontSize: 13 }}>Replies, tasks and deadlines <ArrowRight size={14} strokeWidth={1.5} /></button>
        </div>
      </div>
    </div>
  );
}
