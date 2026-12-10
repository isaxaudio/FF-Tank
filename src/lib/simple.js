// src/lib/simple.js — "simple view": a short menu, a plain home screen and filters tucked behind one button.
// It is on by default and remembered per browser; "Show everything" in the sidebar turns the full CRM back on.
// Nothing is removed: every screen keeps its URL and is one click away under "More".
import { useEffect, useState } from "react";

const KEY = "ff:simple";
export function isSimple() { try { return localStorage.getItem(KEY) !== "0"; } catch { return true; } }
export function setSimple(on) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* private mode: the choice lasts for this page */ }
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ff:simple", { detail: !!on }));
}
export function useSimple() {
  const [on, setOn] = useState(isSimple);
  useEffect(() => { const h = e => setOn(!!e.detail); window.addEventListener("ff:simple", h); return () => window.removeEventListener("ff:simple", h); }, []);
  return on;
}

// Today's three: a short checklist a person ticks off themselves. Kept per day in this browser.
const dayKey = day => `ff:three:${day}`;
export function loadThree(day) { try { return JSON.parse(localStorage.getItem(dayKey(day)) || "{}") || {}; } catch { return {}; } }
export function saveThree(day, done) { try { localStorage.setItem(dayKey(day), JSON.stringify(done)); } catch { /* ignore */ } }
