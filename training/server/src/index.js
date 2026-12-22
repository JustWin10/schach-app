// Server für Justins Trainings-App
// - liefert die App aus, speichert Plan, Trainings, Ideen und Chat (Durable Object)
// - Coach: Text oder Sprachnachricht an ein kostenloses KI-Modell
// - Connector (MCP) für Claude unter /mcp/<zugangscode>
import { STARTPLAN } from "./plan.js";

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const GEMINI_NATIV = "https://generativelanguage.googleapis.com/v1beta/models/";
const MCP_VERSIONEN = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const TAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MAX_AUDIO = 8000000; // Zeichen base64, rund 3 Minuten

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const liste = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);
const heute = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
const plusTage = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const neueId = (p) => p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function tokenOk(env, t) {
  if (!t || !env.TOKEN_HASH) return false;
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("") === String(env.TOKEN_HASH).trim().toLowerCase();
}
const store = (env) => env.STORE.get(env.STORE.idFromName("justin"));

/* ---------- Plan-Logik ---------- */
export function wocheNr(D, tag) {
  return Math.max(1, Math.floor((new Date(tag + "T12:00:00Z") - new Date(D.planStart + "T12:00:00Z")) / 864e5 / 7) + 1);
}
export const istEntlastung = (D, w) => !!D.blockWochen && w % D.blockWochen === 0;
export function einheitInWoche(D, e, w) {
  return e.slots.map((s) => {
    const v = s.varianten[(w - 1) % s.varianten.length];
    const u = D.uebungen.find((x) => x.id === v.u);
    return { slot: s.id, uebung: v.u, name: u ? u.name : v.u, art: u ? u.art : "wdh", muskel: s.muskel, saetze: istEntlastung(D, w) && s.saetze > 2 ? s.saetze - 1 : s.saetze, ziel: v.ziel, pause: s.pause };
  });
}
const min = (z) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(z)); return m ? m[1] * 60 + +m[2] : NaN; };
const inRuhe = (D, tag, zeit) => (D.ruhe || []).some((r) => r.tag === tag && min(zeit) >= min(r.von) && min(zeit) <= min(r.bis));

export function pruefePlan(D) {
  const f = [];
  if (!D || typeof D !== "object" || Array.isArray(D)) throw new Error("daten muss ein Objekt sein");
  if (!/^\d{4}-\d\d-\d\d$/.test(D.planStart || "")) f.push("planStart muss YYYY-MM-DD sein");
  if (!Array.isArray(D.uebungen) || !Array.isArray(D.einheiten) || !D.einheiten.length) throw new Error("uebungen und einheiten müssen Listen sein, einheiten nicht leer");
  for (const r of D.ruhe || []) if (!r || !Number.isInteger(r.tag) || Number.isNaN(min(r.von)) || Number.isNaN(min(r.bis))) f.push("ruhe: tag 0 bis 6, von und bis als HH:MM");
  const ids = new Set();
  for (const u of D.uebungen) {
    if (!u || !u.id || !u.name) { f.push("Übung ohne id oder name"); continue; }
    if (ids.has(u.id)) f.push("Übung doppelt: " + u.id);
    ids.add(u.id);
    if (!["wdh", "sek", "min"].includes(u.art)) f.push(u.id + ": art muss wdh, sek oder min sein");
  }
  for (const u of D.uebungen) for (const e of (u && u.ersatz) || []) if (!ids.has(e)) f.push(u.id + ": Ersatz " + e + " gibt es nicht");
  const eids = new Set();
  for (const e of D.einheiten) {
    const n = (e && (e.id || e.titel)) || "?";
    if (!e || !e.id || !e.titel) { f.push("Einheit ohne id oder titel"); continue; }
    if (eids.has(e.id)) f.push("Einheit doppelt: " + e.id);
    eids.add(e.id);
    if (!Number.isInteger(e.tag) || e.tag < 0 || e.tag > 6) f.push(n + ": tag muss 0 (Sonntag) bis 6 (Samstag) sein");
    if (Number.isNaN(min(e.zeit))) f.push(n + ": zeit muss HH:MM sein");
    else if (inRuhe(D, e.tag, e.zeit)) f.push(n + ": " + TAGE[e.tag] + " " + e.zeit + " liegt in einer Ruhezeit");
    if (!Array.isArray(e.slots) || !e.slots.length) { f.push(n + ": slots fehlen"); continue; }
    const sids = new Set();
    for (const s of e.slots) {
      if (!s || !s.id || sids.has(s.id)) f.push(n + ": Slot ohne id oder doppelt");
      else sids.add(s.id);
      if (!s) continue;
      if (!(Number.isInteger(s.saetze) && s.saetze >= 1 && s.saetze <= 10)) f.push(n + "/" + s.id + ": saetze 1 bis 10");
      if (!(Number(s.pause) >= 0 && Number(s.pause) <= 600)) f.push(n + "/" + s.id + ": pause in Sekunden, 0 bis 600");
      if (!Array.isArray(s.varianten) || !s.varianten.length) { f.push(n + "/" + s.id + ": varianten fehlen"); continue; }
      for (const v of s.varianten) {
        if (!v || !ids.has(v.u)) f.push(n + "/" + s.id + ": Übung " + (v && v.u) + " gibt es nicht");
        else if (!Array.isArray(v.ziel) || v.ziel.length !== 2 || !(v.ziel[0] > 0 && v.ziel[0] <= v.ziel[1])) f.push(n + "/" + s.id + ": ziel muss [von, bis] sein");
      }
    }
  }
  if (f.length) throw new Error("Plan nicht gespeichert: " + f.join("; "));
}

function pruefeTraining(t) {
  if (!t || typeof t !== "object" || !/^[A-Za-z0-9_-]{3,60}$/.test(t.id || "") || !/^\d{4}-\d\d-\d\d$/.test(t.datum || "")) return null;
  const zahl = (x, max) => { const n = Number(x); return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };
  return {
    id: t.id, datum: t.datum, einheit: String(t.einheit || "frei").slice(0, 40), titel: String(t.titel || "").slice(0, 80), woche: zahl(t.woche, 999) || 0,
    dauer: zahl(t.dauer, 600), grad: String(t.grad || "").slice(0, 30), notiz: String(t.notiz || "").slice(0, 1000),
    saetze: (Array.isArray(t.saetze) ? t.saetze : []).slice(0, 80).filter((s) => s && s.u).map((s) => ({
      u: String(s.u).slice(0, 40), wert: zahl(s.wert, 9999) || 0, ...(zahl(s.kg, 500) ? { kg: zahl(s.kg, 500) } : {}),
      ...(["leicht", "passt", "schwer"].includes(s.gefuehl) ? { gefuehl: s.gefuehl } : {}),
    })),
  };
}

/* ---------- KI ---------- */
async function mitFrist(url, opt, ms) {
  const ac = new AbortController();
  const uhr = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { ...opt, signal: ac.signal });
    const text = await r.text();
    if (!r.ok) throw new Error(r.status + " " + text.slice(0, 160));
    return JSON.parse(text);
  } finally { clearTimeout(uhr); }
}
async function kiText(env, messages, log) {
  for (const a of liste(env.ANBIETER)) {
    const nv = a === "nvidia", key = nv ? env.NVIDIA_API_KEY : env.GEMINI_API_KEY;
    if (!key) continue;
    for (const model of liste(nv ? env.NVIDIA_MODELLE : env.GEMINI_MODELLE)) {
      try {
        const j = await mitFrist(nv ? NVIDIA_URL : GEMINI_URL, {
          method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
          body: JSON.stringify({ model, messages, max_tokens: 1500, temperature: 0.3 }),
        }, Number(env.WARTEZEIT_MS) || 30000);
        const t = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (!t || !t.trim()) throw new Error("leere Antwort");
        log.push("ok " + model);
        return t;
      } catch (e) { log.push(model + ": " + (e.name === "AbortError" ? "keine Antwort" : e.message)); }
    }
  }
  return null;
}
async function verstehe(env, audio, D, log) {
  if (!env.GEMINI_API_KEY) { log.push("GEMINI_API_KEY fehlt"); return null; }
  const auftrag = "Schreibe diese deutsche Sprachnachricht wörtlich als Text auf. Es geht um Calisthenics, Krafttraining und Bouldern. Schreibe Fachbegriffe richtig, auch wenn sie undeutlich oder falsch ausgesprochen sind, zum Beispiel: "
    + D.uebungen.map((u) => u.name).join(", ") + ", Muscle-up, Front Lever, Dyno, Heelhook, Campusboard. Er spricht oft schnell oder nuschelt. Ergibt ein Wort im Satz keinen Sinn, nimm das ähnlich klingende Wort, das passt, zum Beispiel „einen Muscle-up schaffen“ statt „einen Muscle-up-Marsch machen“. Lass Ähs weg. Gib nur den Text aus, ohne Zeitangaben und ohne Formatierung. Hörst du keine Sprache, gib nur [leer] aus.";
  for (const model of liste(env.AUDIO_MODELLE)) {
    try {
      const j = await mitFrist(GEMINI_NATIV + model + ":generateContent", {
        method: "POST", headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: auftrag }, { inline_data: { mime_type: "audio/wav", data: audio } }] }], generationConfig: { temperature: 0 } }),
      }, 45000);
      const c = j.candidates && j.candidates[0];
      const t = (((c && c.content && c.content.parts) || []).filter((p) => !p.thought).map((p) => p.text || "").join("")).trim();
      if (!t) throw new Error("leere Antwort");
      log.push("Audio ok " + model);
      return t === "[leer]" ? "" : t;
    } catch (e) { log.push("Audio " + model + ": " + (e.name === "AbortError" ? "keine Antwort" : e.message)); }
  }
  return null;
}
function leseJson(t) {
  const m = String(t).match(/\{[\s\S]*\}/);
  if (m) try { const j = JSON.parse(m[0]); if (j && typeof j.antwort === "string") return j; } catch (e) {}
  return { antwort: String(t).replace(/```\w*/g, "").trim(), idee: null };
}

/* ---------- Einstieg ---------- */
export default {
  async fetch(req, env) {
    const p = new URL(req.url).pathname;
    if (p === "/api/health") return json({ ok: true, app: "trainings-app", nvidia: !!env.NVIDIA_API_KEY, gemini: !!env.GEMINI_API_KEY });
    if (p.startsWith("/mcp/")) {
      let t = ""; try { t = decodeURIComponent(p.slice(5).split("/")[0]); } catch (e) {}
      if (!(await tokenOk(env, t))) return new Response("Not found", { status: 404 });
      return store(env).fetch(new Request("https://do/mcp", req));
    }
    if (p.startsWith("/api/")) {
      const m = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
      if (!(await tokenOk(env, m ? m[1].trim() : ""))) return json({ fehler: "Zugangscode fehlt oder stimmt nicht" }, 401);
      return store(env).fetch(new Request("https://do" + p, req));
    }
    if (p.startsWith("/.well-known/")) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(req);
  },
};

/* ---------- Connector ---------- */
const ANLEITUNG = `Connector zu Justins Trainings-App (Calisthenics und Bouldern). Du bist sein Trainer: Du liest, was er trainiert hat, und passt den Plan an.
Starte immer mit ueberblick. Dort stehen auch offene Ideen, die er in der App per Text oder Sprachnachricht geschickt hat. Beantworte jede mit idee_beantworten, nachdem du sie eingebaut oder abgelehnt hast.
Plan: Jede Einheit hat Slots (eine Muskelgruppe). Jeder Slot hat eine oder mehrere varianten, die App wechselt jede Woche zur nächsten. Slots mit haupt=true haben nur eine Variante, damit der Fortschritt messbar bleibt. Jede blockWochen-te Woche ist Entlastung mit einem Satz weniger.
tag: 0 = Sonntag bis 6 = Samstag. optional=true heißt: nur wenn in der Woche Zeit ist, eine ausgelassene optionale Einheit ist kein Rückstand. Ziel sind zweimal Bouldern und ein bis zwei Home-Trainings pro Woche. In den Ruhezeiten (ruhe) dürfen keine Einheiten beginnen und es kommen keine Erinnerungen.
Steigerung: Schafft er in allen Sätzen das obere Ziel und war es nicht schwer, Ziel oder Gewicht erhöhen. War es zweimal schwer oder unter dem unteren Ziel, etwas zurückgehen. Meldet er Schmerzen, die Übung herausnehmen und bei anhaltenden Schmerzen zum Arzt raten.
Erzählt er dir sein Training im Gespräch, trag es mit training_eintragen ein. Sag ihm nach Änderungen kurz mit nachricht_setzen in der App, was neu ist.`;
const T = (name, title, description, props = {}, required = [], ro = false, weg = false) => ({
  name, title, description, inputSchema: { type: "object", properties: props, required, additionalProperties: false },
  annotations: { title, readOnlyHint: ro, destructiveHint: weg, openWorldHint: false },
});
const S = { type: "string" }, I = { type: "integer" };
const EINHEIT = { type: "object", description: "Aufbau wie in plan_lesen: id, titel, tag, zeit, dauer, optional?, typ (kraft|bouldern), aufwaermen, slots[{id, muskel, haupt?, saetze, pause, varianten[{u, ziel:[von,bis]}]}]" };
const UEB = { type: "object", description: "id, name, gruppe (zug|druck|schulter|bauch|beine|bouldern), geraet, art (wdh|sek|min), tipp, optional kg (true = mit Gewicht), seite (true = pro Seite), ersatz (ids), steigern (Text)" };
const TOOLS = [
  T("ueberblick", "Überblick", "Stand von Justin: Woche, Einheiten dieser Woche mit Übungen, letzte Trainings mit allen Sätzen, Bestwerte, offene Ideen, Nachricht.", {}, [], true),
  T("plan_lesen", "Plan lesen", "Der komplette Plan mit Einheiten, Übungen, Ruhezeiten und Version.", {}, [], true),
  T("plan_speichern", "Plan ersetzen", "Ersetzt den kompletten Plan. Vorher plan_lesen und dessen version als version_vorher angeben.", { daten: { type: "object" }, version_vorher: I }, ["daten", "version_vorher"]),
  T("einheit_speichern", "Einheit speichern", "Legt eine Trainingseinheit an oder ersetzt die mit gleicher id. Kann neue Übungen gleich mitbringen.", { einheit: EINHEIT, neue_uebungen: { type: "array", items: UEB } }, ["einheit"]),
  T("einheit_entfernen", "Einheit entfernen", "Entfernt eine Einheit aus dem Plan. Eingetragene Trainings bleiben.", { id: S }, ["id"], false, true),
  T("uebungen_speichern", "Übungen speichern", "Legt Übungen im Katalog an oder ersetzt sie.", { uebungen: { type: "array", items: UEB, minItems: 1 } }, ["uebungen"]),
  T("training_lesen", "Trainings lesen", "Eingetragene Trainings, neueste zuerst.", { seit: { type: "string", description: "YYYY-MM-DD" }, uebung: { type: "string", description: "Nur Trainings mit dieser Übungs-id" }, anzahl: { type: "integer", description: "Standard 20" } }, [], true),
  T("training_eintragen", "Training eintragen", "Trägt ein Training ein, das Justin dir erzählt hat. Gleiche id ersetzt das alte.", {
    datum: { type: "string", description: "YYYY-MM-DD, sonst heute" }, id: S, einheit: { type: "string", description: "id der Einheit oder frei" }, titel: S, dauer: { type: "integer", description: "Minuten" }, grad: { type: "string", description: "höchster Bouldergrad" }, notiz: S,
    saetze: { type: "array", items: { type: "object", properties: { u: { type: "string", description: "Übungs-id" }, wert: { type: "number" }, kg: { type: "number" }, gefuehl: { type: "string", enum: ["leicht", "passt", "schwer"] } }, required: ["u", "wert"] } },
  }, ["saetze"]),
  T("training_loeschen", "Training löschen", "Löscht ein eingetragenes Training.", { id: S }, ["id"], false, true),
  T("ideen_lesen", "Ideen lesen", "Justins Ideen aus der App mit der ersten Einschätzung des Coach-Modells.", { status: { type: "string", enum: ["offen", "eingebaut", "abgelehnt"] } }, [], true),
  T("idee_beantworten", "Idee beantworten", "Setzt den Status einer Idee und zeigt Justin deine Antwort in der App.", { id: S, status: { type: "string", enum: ["offen", "eingebaut", "abgelehnt"] }, antwort: S }, ["id", "status", "antwort"]),
  T("nachricht_setzen", "Nachricht an Justin", "Kurze Nachricht auf der Startseite. Leerer Text entfernt sie.", { text: S }, ["text"]),
  T("chat_lesen", "Coach-Chat lesen", "Letzte Nachrichten aus dem Coach-Chat.", { anzahl: I }, [], true),
  T("ki_status", "KI-Status", "Letzte Anfragen an die kostenlosen KI-Modelle und Fehler.", {}, [], true),
];

const setze = (arr, x) => { const i = arr.findIndex((y) => y.id === x.id); if (i >= 0) arr[i] = x; else arr.push(x); };

/* ---------- Speicher ---------- */
export class Store {
  constructor(ctx, env) { this.s = ctx.storage; this.env = env; }

  async plan() {
    const t = await this.s.get("plan");
    if (t) return JSON.parse(t);
    await this.s.put("plan", JSON.stringify(STARTPLAN));
    return structuredClone(STARTPLAN);
  }
  async aenderePlan(fn) {
    const D = await this.plan();
    fn(D);
    pruefePlan(D);
    D.version = (Number(D.version) || 0) + 1;
    D.stand = heute();
    await this.s.put("plan", JSON.stringify(D));
    return { ok: true, version: D.version };
  }
  async trainings() {
    const m = await this.s.list({ prefix: "t:" });
    return [...m.values()].sort((a, b) => b.datum.localeCompare(a.datum) || String(b.id).localeCompare(String(a.id)));
  }
  async ideen() { return (await this.s.get("ideen")) || []; }
  async chat() { return (await this.s.get("chat")) || []; }

  async fetch(req) {
    const p = new URL(req.url).pathname, m = req.method;
    try {
      if (p === "/mcp") return await this.mcp(req);
      if (p === "/api/stand" && m === "GET")
        return json({ plan: await this.plan(), trainings: (await this.trainings()).slice(0, 400), ideen: await this.ideen(), chat: (await this.chat()).slice(-60), einst: (await this.s.get("einst")) || {} });
      if (p === "/api/training" && m === "PUT") {
        const t = pruefeTraining(await req.json());
        if (!t) return json({ fehler: "Training unvollständig" }, 400);
        await this.s.put("t:" + t.id, t);
        return json({ ok: true });
      }
      if (p.startsWith("/api/training/") && m === "DELETE") { await this.s.delete("t:" + decodeURIComponent(p.slice(14))); return json({ ok: true }); }
      if (p === "/api/einst" && m === "PUT") {
        const e = await req.json(), D = await this.plan(), zeiten = {};
        for (const [k, z] of Object.entries((e && e.zeiten) || {})) {
          const x = D.einheiten.find((y) => y.id === k);
          if (x && !Number.isNaN(min(z)) && !inRuhe(D, x.tag, z)) zeiten[k] = z;
        }
        await this.s.put("einst", { an: !!(e && e.an), zeiten });
        return json({ ok: true });
      }
      if (p === "/api/coach" && m === "POST") return await this.coach(await req.json());
      if (p === "/api/chat" && m === "DELETE") { await this.s.delete("chat"); return json({ ok: true }); }
    } catch (e) {
      return json({ fehler: e instanceof SyntaxError ? "Kein gültiges JSON" : "Serverfehler: " + e.message }, e instanceof SyntaxError ? 400 : 500);
    }
    return json({ fehler: "Unbekannte Adresse" }, 404);
  }

  async coach(b) {
    const D = await this.plan(), log = [];
    let text = String((b && b.text) || "").trim().slice(0, 3000);
    const sprache = !!(b && b.audio);
    const merke = async () => { const l = (await this.s.get("log")) || []; l.push({ zeit: new Date().toISOString(), schritte: log }); await this.s.put("log", l.slice(-25)); };
    if (sprache) {
      if (typeof b.audio !== "string" || b.audio.length > MAX_AUDIO) return json({ fehler: "Die Aufnahme ist zu lang. Bitte höchstens 3 Minuten." }, 413);
      const t = await verstehe(this.env, b.audio, D, log);
      if (t === null) { await merke(); return json({ fehler: "Die Aufnahme konnte gerade nicht in Text umgewandelt werden. Versuch es gleich nochmal oder tipp es kurz." }, 503); }
      if (!t) { await merke(); return json({ fehler: "Ich habe keine Sprache gehört. Sprich nah am Handy und versuch es nochmal." }, 422); }
      text = t.slice(0, 3000);
    }
    if (!text) return json({ fehler: "Keine Nachricht" }, 400);
    const t = heute(), w = wocheNr(D, t), trainings = await this.trainings();
    const name = (id) => (D.uebungen.find((u) => u.id === id) || { name: id }).name;
    const woche = D.einheiten.map((e) => TAGE[e.tag] + " " + e.titel + " (ca. " + e.dauer + " min" + (e.optional ? ", freiwillig" : "") + "): " + einheitInWoche(D, e, w).map((x) => x.saetze + "× " + x.name + " " + x.ziel.join("–") + " " + x.art).join(", ")).join("\n");
    const letzte = trainings.slice(0, 6).map((x) => x.datum + " " + x.titel + ": " + x.saetze.map((s) => name(s.u) + " " + s.wert + (s.kg ? " mit " + s.kg + " kg" : "") + (s.gefuehl ? " (" + s.gefuehl + ")" : "")).join(", ") + (x.notiz ? ". Notiz: " + x.notiz : "")).join("\n") || "noch keine";
    const sys = `Du bist der Coach in Justins Trainings-App für Calisthenics und Bouldern. Heute ist ${TAGE[new Date(t + "T12:00:00Z").getUTCDay()]}, ${t}.
Ziele: ${(D.ziele || []).join(", ")}. Startwerte: ${Object.entries(D.startwerte || {}).map((x) => name(x[0]) + " " + x[1]).join(", ")}. Geräte: ${(D.geraete || []).join(", ")}.
Plan diese Woche:
${woche}
Letzte Trainings:
${letzte}
Justin schickt Fragen oder eigene Ideen. Antworte auf Deutsch, per Du, in höchstens 5 kurzen, einfachen Sätzen, ehrlich und konkret. Passt eine Idee nicht oder wird es zu viel, sag das klar.
Bei einer Idee für den Plan: Schätze ein, ob sie gut ist, an welchem Tag sie passt, ob es damit zu viel wird und welche Übung dafür rausfliegen oder getauscht werden sollte. Du änderst den Plan nicht selbst, das macht Claude später. Behaupte also nie, etwas sei schon eingebaut.
Die Nachrichten kommen oft aus einer Spracherkennung und können Hörfehler enthalten. Klingt ein Begriff seltsam oder kennst du die Übung nicht, tu nicht so, als gäbe es sie, sondern nimm das Naheliegende an oder frag kurz nach (dann idee null).
Ist ein Ziel noch zu früh, sag nicht nur nein, sondern nenne den ersten konkreten Schritt dorthin und ab wann es passt.
Bei Schmerzen: Übung weglassen, bei starken oder anhaltenden Schmerzen zum Arzt.
Antworte nur mit JSON: {"antwort":"...","idee":null} oder bei einer Idee für den Plan {"antwort":"...","idee":{"kurz":"Idee in wenigen Wörtern","urteil":"gut|geht|lieber nicht","tag":"Wochentag oder leer","zu_viel":true|false,"ersetzt":"Übung oder leer"}}`;
    const alt = (await this.chat()).slice(-8).map((x) => ({ role: x.von === "ich" ? "user" : "assistant", content: x.text }));
    const roh = await kiText(this.env, [{ role: "system", content: sys }, ...alt, { role: "user", content: text }], log);
    await merke();
    const j = roh ? leseJson(roh) : { antwort: "Der Coach ist gerade nicht erreichbar. Deine Nachricht ist gespeichert, Claude sieht sie beim nächsten Mal.", idee: { kurz: text.slice(0, 80) } };
    const jetzt = new Date().toISOString();
    let idee = null;
    if (j.idee && typeof j.idee === "object") {
      const i = j.idee, k = (x, n) => String(x || "").slice(0, n);
      idee = { id: neueId("i"), datum: t, text, kurz: k(i.kurz, 100) || text.slice(0, 80), urteil: ["gut", "geht", "lieber nicht"].includes(i.urteil) ? i.urteil : "", tag: k(i.tag, 20), zuViel: i.zu_viel === true, ersetzt: k(i.ersetzt, 60), einschaetzung: k(j.antwort, 1500), status: "offen" };
      const l = await this.ideen();
      l.push(idee);
      await this.s.put("ideen", l.slice(-100));
    }
    const c = await this.chat();
    c.push({ von: "ich", text, zeit: jetzt, ...(sprache ? { sprache: true } : {}) }, { von: "coach", text: j.antwort.slice(0, 3000), zeit: jetzt, ...(idee ? { idee: idee.id } : {}) });
    await this.s.put("chat", c.slice(-80));
    return json({ text, antwort: j.antwort, idee, ohneKi: !roh });
  }

  async mcp(req) {
    if (req.method === "DELETE") return new Response(null, { status: 204 });
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
    let msg;
    try { msg = await req.json(); } catch (e) { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
    const out = [];
    for (const m of Array.isArray(msg) ? msg : [msg]) { const r = await this.rpc(m); if (r) out.push(r); }
    return out.length ? json(Array.isArray(msg) ? out : out[0]) : new Response(null, { status: 202 });
  }
  async rpc(m) {
    if (!m || m.id === undefined || m.id === null) return null;
    const ok = (result) => ({ jsonrpc: "2.0", id: m.id, result });
    const p = m.params || {};
    switch (m.method) {
      case "initialize": return ok({ protocolVersion: MCP_VERSIONEN.includes(p.protocolVersion) ? p.protocolVersion : MCP_VERSIONEN[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "trainings-app", title: "Justins Trainings-App", version: "1.0.0" }, instructions: ANLEITUNG });
      case "ping": return ok({});
      case "tools/list": return ok({ tools: TOOLS });
      case "resources/list": return ok({ resources: [] });
      case "resources/templates/list": return ok({ resourceTemplates: [] });
      case "prompts/list": return ok({ prompts: [] });
      case "tools/call": {
        if (!TOOLS.some((t) => t.name === p.name)) return ok({ content: [{ type: "text", text: "Unbekanntes Werkzeug: " + p.name }], isError: true });
        try { return ok({ content: [{ type: "text", text: JSON.stringify(await this["w_" + p.name](p.arguments || {}), null, 1) }] }); }
        catch (e) { return ok({ content: [{ type: "text", text: "Fehler: " + e.message }], isError: true }); }
      }
    }
    return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } };
  }

  async w_ueberblick() {
    const D = await this.plan(), t = heute(), w = wocheNr(D, t), tr = await this.trainings();
    const montag = plusTage(t, -((new Date(t + "T12:00:00Z").getUTCDay() + 6) % 7));
    const best = {};
    for (const x of tr) for (const s of x.saetze) {
      const b = best[s.u];
      if (!b || (s.kg || 0) > (b.kg || 0) || ((s.kg || 0) === (b.kg || 0) && s.wert > b.wert)) best[s.u] = { wert: s.wert, kg: s.kg, datum: x.datum };
    }
    return {
      heute: t, woche: w, gestartet: t >= D.planStart, planStart: D.planStart, entlastungswoche: istEntlastung(D, w), planVersion: D.version, ziele: D.ziele, startwerte: D.startwerte,
      dieseWoche: D.einheiten.map((e) => ({ id: e.id, tag: TAGE[e.tag], zeit: e.zeit, titel: e.titel, optional: !!e.optional, erledigt: tr.some((x) => x.einheit === e.id && x.datum >= montag), uebungen: einheitInWoche(D, e, w).map((x) => x.saetze + "× " + x.uebung + " " + x.ziel.join("–") + " " + x.art) })),
      letzteTrainings: tr.slice(0, 6), trainingsGesamt: tr.length, bestwerte: best, offeneIdeen: (await this.ideen()).filter((i) => i.status === "offen"), nachricht: D.nachricht || null,
    };
  }
  async w_plan_lesen() { return this.plan(); }
  async w_plan_speichern(a) {
    const alt = await this.plan(), neu = a.daten;
    if (a.version_vorher !== alt.version) throw new Error("Version passt nicht: gespeichert ist " + alt.version + ". Erst plan_lesen.");
    pruefePlan(neu);
    neu.version = alt.version + 1; neu.stand = heute();
    await this.s.put("plan", JSON.stringify(neu));
    return { ok: true, version: neu.version };
  }
  async w_einheit_speichern(a) {
    if (!a.einheit) throw new Error("einheit fehlt");
    return this.aenderePlan((D) => { for (const u of a.neue_uebungen || []) setze(D.uebungen, u); setze(D.einheiten, a.einheit); });
  }
  async w_einheit_entfernen(a) {
    return this.aenderePlan((D) => { const n = D.einheiten.filter((e) => e.id !== a.id); if (n.length === D.einheiten.length) throw new Error("Keine Einheit " + a.id); D.einheiten = n; });
  }
  async w_uebungen_speichern(a) { return this.aenderePlan((D) => { for (const u of a.uebungen || []) setze(D.uebungen, u); }); }
  async w_training_lesen(a) {
    return (await this.trainings()).filter((t) => (!a.seit || t.datum >= a.seit) && (!a.uebung || t.saetze.some((s) => s.u === a.uebung))).slice(0, Math.max(1, Math.min(200, a.anzahl || 20)));
  }
  async w_training_eintragen(a) {
    const D = await this.plan(), tag = a.datum || heute();
    const fremd = (a.saetze || []).filter((s) => !D.uebungen.some((u) => u.id === s.u)).map((s) => s.u);
    if (fremd.length) throw new Error("Unbekannte Übungs-ids: " + [...new Set(fremd)].join(", ") + ". Erst mit uebungen_speichern anlegen.");
    const e = D.einheiten.find((x) => x.id === a.einheit);
    const t = pruefeTraining({ ...a, id: a.id || neueId("t"), datum: tag, titel: a.titel || (e ? e.titel : "Freies Training"), woche: wocheNr(D, tag) });
    if (!t) throw new Error("datum oder id ungültig");
    await this.s.put("t:" + t.id, t);
    return { ok: true, id: t.id };
  }
  async w_training_loeschen(a) { if (!(await this.s.delete("t:" + a.id))) throw new Error("Kein Training " + a.id); return { ok: true }; }
  async w_ideen_lesen(a) { return (await this.ideen()).filter((i) => !a.status || i.status === a.status).reverse(); }
  async w_idee_beantworten(a) {
    const l = await this.ideen(), i = l.find((x) => x.id === a.id);
    if (!i) throw new Error("Keine Idee " + a.id);
    if (!["offen", "eingebaut", "abgelehnt"].includes(a.status)) throw new Error("status ungültig");
    i.status = a.status; i.antwortClaude = String(a.antwort || "").slice(0, 1500); i.beantwortet = heute();
    await this.s.put("ideen", l);
    return { ok: true };
  }
  async w_nachricht_setzen(a) { const text = String(a.text || "").trim(); return this.aenderePlan((D) => { if (text) D.nachricht = { text, datum: heute() }; else delete D.nachricht; }); }
  async w_chat_lesen(a) { return (await this.chat()).slice(-Math.max(1, Math.min(80, a.anzahl || 20))); }
  async w_ki_status() { return { nvidia: !!this.env.NVIDIA_API_KEY, gemini: !!this.env.GEMINI_API_KEY, letzte: ((await this.s.get("log")) || []).slice(-10).reverse() }; }
}
