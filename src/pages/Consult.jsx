import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { init } from "../components/data";
import { Avatar, Btn, Chip, Tag, NeuInput, inset, neu } from "../components/ui";
import { api } from "../supabase";

/* DEMO data: reports and lab results will come from the patient app later.
   They are NOT saved with the consult. */
const REPORTS = [
  { id: "r1", name: "MRI Brain", date: "12 Sep 2026", note: "No acute abnormality. Mild sinus mucosal thickening." },
  { id: "r2", name: "Previous prescription", date: "02 Aug 2026", note: "Sumatriptan 50mg, as needed. Advised hydration and sleep hygiene." },
  { id: "r3", name: "Discharge summary", date: "14 Jun 2026", note: "Observed for 24h for severe headache. Discharged stable." },
];
const LABS = [
  { id: "l1", name: "CBC", date: "28 Sep 2026", rows: [["Hemoglobin", "13.2 g/dL", "ok"], ["WBC", "11.8 x10³/µL", "bad"], ["Platelets", "250 x10³/µL", "ok"]] },
  { id: "l2", name: "Lipid profile", date: "28 Sep 2026", rows: [["Total cholesterol", "212 mg/dL", "bad"], ["HDL", "52 mg/dL", "ok"], ["LDL", "130 mg/dL", "bad"]] },
  { id: "l3", name: "Blood sugar", date: "28 Sep 2026", rows: [["Fasting glucose", "92 mg/dL", "ok"], ["HbA1c", "5.4 %", "ok"]] },
];

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

const ICONS = {
  records: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" /></>),
  rx: (<><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11v6M9 14h6" /></>),
  history: (<><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>),
};

/* round icon button with tooltip + optional badge */
function IconBtn({ icon, label, active, badge, onClick }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} aria-pressed={active}
      className={`relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full shadow-neu-s transition active:scale-95 active:shadow-press motion-reduce:transition-none ${
        active ? "bg-navy text-white" : "bg-bg text-navy"
      }`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[22px]">
        {ICONS[icon]}
      </svg>
      {badge > 0 && (
        <i className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-bad text-[10px] font-bold not-italic text-white ring-2 ring-bg">{badge}</i>
      )}
    </button>
  );
}

const Close = ({ onClick }) => <Chip sm onClick={onClick}>Close</Chip>;

/* ---------- call screen (sits in the right column, NOT fullscreen) ---------- */
function CallPanel({ call, patient, onEnd }) {
  const { kind, startedAt } = call;
  const [, tick] = useState(0), [mic, setMic] = useState(true), [cam, setCam] = useState(kind === "Video");
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const secs = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const ctl = (on) =>
    `grid size-11 cursor-pointer place-items-center rounded-full text-xs font-bold transition active:scale-95 ${on ? "bg-white/20 text-white" : "bg-white text-navy"}`;
  return (
    <section className={`${neu} flex h-full min-h-[440px] flex-col overflow-hidden`}>
      <div className="relative grid flex-1 place-items-center bg-navy text-white">
        <div className="text-center">
          <div className="mx-auto mb-3 grid size-20 place-items-center rounded-full bg-white/15 font-display text-2xl font-bold">{init(patient.name)}</div>
          <div className="font-display text-lg font-bold">{patient.name}</div>
          <div className="text-[13px] opacity-75">{kind} call · {fmt(secs)}</div>
        </div>
        {kind === "Video" && (
          <div className="absolute right-3 top-3 grid h-24 w-36 place-items-center rounded-xl bg-white/15 text-xs">
            {cam ? "You" : "Camera off"}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-3">
          <button className={ctl(mic)} onClick={() => setMic(!mic)} aria-pressed={!mic} aria-label="Toggle microphone">{mic ? "Mic" : "Muted"}</button>
          {kind === "Video" && <button className={ctl(cam)} onClick={() => setCam(!cam)} aria-pressed={!cam} aria-label="Toggle camera">{cam ? "Cam" : "Off"}</button>}
          <button onClick={onEnd} className="grid h-11 cursor-pointer place-items-center rounded-full bg-bad px-5 text-sm font-bold text-white transition active:scale-95">End</button>
        </div>
      </div>
    </section>
  );
}

/* ---------- reports + lab tests (demo data) ---------- */
function ReportsPanel({ onClose }) {
  const [tab, setTab] = useState("reports"), [sel, setSel] = useState(null);
  const list = tab === "reports" ? REPORTS : LABS;
  const item = list.find((x) => x.id === sel);
  const switchTab = (t) => { setTab(t); setSel(null); };
  const tabCls = (on) =>
    `flex-1 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition-colors ${on ? "bg-navy text-white" : "text-navy/70"}`;

  return (
    <section className={`${neu} flex h-full min-h-[440px] flex-col p-5`}>
      <div className="mb-3 flex shrink-0 items-center gap-3">
        <h3 className="text-base">Reports & lab tests</h3>
        <Tag tone="nv">{REPORTS.length + LABS.length} files</Tag>
        <span className="flex-1" />
        <Close onClick={onClose} />
      </div>
      <div className="mb-3 flex shrink-0 gap-1 rounded-full bg-bg p-1 shadow-neu-s">
        <button className={tabCls(tab === "reports")} onClick={() => switchTab("reports")}>Reports</button>
        <button className={tabCls(tab === "labs")} onClick={() => switchTab("labs")}>Lab tests</button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {!item ? (
          <div className="grid gap-2.5">
            {list.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`${inset} flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left`}>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{x.name}</div>
                  <div className="text-[12px] text-t2">{x.date}</div>
                </div>
                {x.rows?.some((r) => r[2] === "bad") && <Tag tone="bad">Abnormal</Tag>}
              </button>
            ))}
          </div>
        ) : (
          <div>
            <div className="mb-3 flex items-center gap-3">
              <Chip sm onClick={() => setSel(null)}>Back</Chip>
              <div className="min-w-0 flex-1 truncate font-semibold">{item.name}</div>
              <span className="text-[12px] text-t2">{item.date}</span>
            </div>
            {item.rows ? (
              <div className={`${inset} divide-y divide-muted/40 px-3.5`}>
                {item.rows.map(([k, v, s]) => (
                  <div key={k} className="flex items-center gap-3 py-2.5 text-[13px]">
                    <span className="flex-1 text-t2">{k}</span>
                    <b className={s === "bad" ? "text-bad" : "text-navy"}>{v}</b>
                  </div>
                ))}
              </div>
            ) : (
              <div className={`${inset} p-3.5 text-[13px] leading-relaxed`}>{item.note}</div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------- earlier visits with this patient (saved on the server) ---------- */
const Sec = ({ title, children }) => (
  <div className="mb-3">
    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-t2">{title}</div>
    {children}
  </div>
);

function HistoryPanel({ history, onClose }) {
  const [sel, setSel] = useState(null);
  const item = history.find((h) => h.id === sel);

  return (
    <section className={`${neu} flex h-full min-h-[440px] flex-col p-5`}>
      <div className="mb-3 flex shrink-0 items-center gap-3">
        <h3 className="text-base">Past visits</h3>
        <Tag tone="nv">{history.length}</Tag>
        <span className="flex-1" />
        <Close onClick={onClose} />
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {!history.length && <div className="text-[13px] text-t2">No earlier visits with this patient.</div>}

        {!item ? (
          <div className="grid gap-2.5">
            {history.map((h) => (
              <button key={h.id} onClick={() => setSel(h.id)} className={`${inset} flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left`}>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{h.appointment.reason || "Consultation"}</div>
                  <div className="text-[12px] text-t2">{fmtDate(h.completedAt)}</div>
                </div>
                <Tag tone="nv">{h.appointment.type}</Tag>
              </button>
            ))}
          </div>
        ) : (
          <div>
            <div className="mb-3 flex items-center gap-3">
              <Chip sm onClick={() => setSel(null)}>Back</Chip>
              <div className="min-w-0 flex-1 truncate font-semibold">{item.appointment.reason || "Consultation"}</div>
              <span className="text-[12px] text-t2">{fmtDate(item.completedAt)}</span>
            </div>

            <Sec title="Visit">
              <div className={`${inset} p-3.5 text-[13px]`}>
                {item.appointment.type}{item.appointment.place ? ` · ${item.appointment.place}` : ""}
                {item.callSeconds != null && <> · {item.callKind} call {fmt(item.callSeconds)}</>}
              </div>
            </Sec>

            {item.notes && (
              <Sec title="Diagnosis / notes">
                <div className={`${inset} p-3.5 text-[13px] leading-relaxed`}>{item.notes}</div>
              </Sec>
            )}

            <Sec title="Prescription">
              <div className={`${inset} divide-y divide-muted/40 px-3.5`}>
                {(item.prescription ?? []).map((m, i) => (
                  <div key={i} className="py-2.5 text-[13px]">
                    <div className="font-semibold text-navy">{m.d}</div>
                    <div className="text-t2">{m.s}</div>
                  </div>
                ))}
              </div>
            </Sec>

            {Array.isArray(item.messages) && item.messages.length > 0 && (
              <Sec title={`Chat · ${item.messages.length} messages`}>
                <div className={`${inset} grid gap-1.5 p-3.5 text-[13px]`}>
                  {item.messages.map((m, i) => (
                    <div key={i}><b className="text-navy">{m.me ? "You" : "Patient"}:</b> {m.t}</div>
                  ))}
                </div>
              </Sec>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------- e-prescription ---------- */
function RxPanel({ rx, setRx, nd, setNd, ns, setNs, notes, setNotes, sent, sending, onSend, readOnly, onClose }) {
  const add = () => { setRx([...rx, { d: nd.trim(), s: ns.trim() || "As directed" }]); setNd(""); setNs(""); };
  return (
    <section className={`${neu} flex h-full min-h-[440px] flex-col p-5`}>
      <div className="mb-3.5 flex shrink-0 items-center gap-3">
        <h3 className="text-base">E-prescription</h3>
        {sent && <Tag tone="ok">Sent</Tag>}
        <span className="flex-1" />
        {onClose && <Close onClick={onClose} />}
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {readOnly ? (
          notes && <div className={`${inset} mb-2.5 p-3.5 text-[13px] leading-relaxed`}>{notes}</div>
        ) : (
          <NeuInput area className="mb-3" label="Diagnosis / notes (saved to patient history)" placeholder="Optional"
            value={notes} onChange={(e) => setNotes(e.target.value)} />
        )}

        {!rx.length && readOnly && <div className="text-[13px] text-t2">No medicines.</div>}
        {rx.map((r, i) => (
          <div key={i} className={`${inset} mb-2.5 flex items-center gap-3 px-3.5 py-2.5`}>
            <div className="flex-1"><div className="font-semibold">{r.d}</div><div className="text-[13px] text-t2">{r.s}</div></div>
            {!readOnly && <Chip sm onClick={() => setRx(rx.filter((_, j) => j !== i))}>Remove</Chip>}
          </div>
        ))}

        {!readOnly && (
          <div className="grid gap-3">
            <NeuInput placeholder="Medicine and dose" value={nd} onChange={(e) => setNd(e.target.value)} />
            <NeuInput placeholder="Instructions" value={ns} onChange={(e) => setNs(e.target.value)} />
          </div>
        )}
      </div>

      {!readOnly && (
        <div className="mt-3.5 flex shrink-0 items-center gap-3">
          <Btn variant="ghost" size="sm" disabled={!nd.trim()} onClick={add}>Add medicine</Btn>
          <span className="flex-1" />
          <Btn size="sm" disabled={!rx.length || sending || sent} onClick={onSend}>
            {sending ? "Sending…" : sent ? "Sent" : "Send prescription"}
          </Btn>
        </div>
      )}
    </section>
  );
}

/* ---------- page ---------- */
export default function Consult({ patient, toast, onCompleted }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const onsite = patient.type === "Onsite";
  const done = patient.status === "completed";
  const CALL_KEY = "mc_call_" + patient.id; // one saved call PER appointment

  const [msgs, setMsgs] = useState([]), [txt, setTxt] = useState("");
  const [rx, setRx] = useState([]), [nd, setNd] = useState(""), [ns, setNs] = useState(""), [notes, setNotes] = useState("");
  const [sent, setSent] = useState(false);       // prescription saved on the server
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [history, setHistory] = useState([]);    // earlier visits with this patient
  const [lastCall, setLastCall] = useState(null); // { kind, seconds } of the call that just ended

  // call survives a remount (kept in sessionStorage): null | { kind, startedAt }
  const [call, setCall] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(CALL_KEY)); } catch { return null; }
  });
  const [panel, setPanel] = useState(null); // null | "records" | "rx" | "history"
  const box = useRef(null);

  // Load anything already saved for this appointment + the patient's earlier visits.
  useEffect(() => {
    let alive = true;
    api(`/consults/${patient.id}`)
      .then(({ consultation: c, history }) => {
        if (!alive) return;
        setHistory(history);
        if (history.length > 0 && patient.status === "upcoming") setPanel("history"); // returning patient: show past visits right away
        if (c) {
          setRx(c.prescription ?? []);
          setNotes(c.notes ?? "");
          setSent(true);
          if (Array.isArray(c.messages)) setMsgs(c.messages);
        }
      })
      .catch((e) => alive && toast(e.message));
    return () => { alive = false; };
  }, [patient.id]);

  useEffect(() => {
    try {
      call ? sessionStorage.setItem(CALL_KEY, JSON.stringify(call)) : sessionStorage.removeItem(CALL_KEY);
    } catch {}
  }, [call]);

  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [msgs]);

  useEffect(() => {
    const esc = (e) => e.key === "Escape" && setPanel(null);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, []);

  const send = () => {
    if (!txt.trim()) return;
    setMsgs([...msgs, { me: 1, t: txt.trim(), at: new Date().toISOString() }]);
    setTxt("");
  };
  const start = (k) => setCall({ kind: k, startedAt: Date.now() });
  const end = () => {
    if (call) setLastCall({ kind: call.kind, seconds: Math.max(0, Math.floor((Date.now() - call.startedAt) / 1000)) });
    setCall(null);
    setPanel((p) => (p === "rx" ? null : p));
    toast("Call ended");
  };
  const toggle = (p) => setPanel(panel === p ? null : p);

  // Editing the prescription after sending means it must be sent again.
  const changeRx = (v) => { setRx(v); setSent(false); };
  const changeNotes = (v) => { setNotes(v); setSent(false); };

  const sendRx = async () => {
    if (sending) return;
    setSending(true);
    try {
      await api(`/consults/${patient.id}/prescription`, {
        method: "POST",
        body: JSON.stringify({ items: rx, notes: notes.trim() || undefined }),
      });
      setSent(true);
      toast("Prescription sent");
    } catch (e) {
      toast(e.message);
    }
    setSending(false);
  };

  const complete = async () => {
    if (finishing) return;
    if (!window.confirm("Complete this consultation? It is saved to the patient's history and cannot be changed.")) return;
    setFinishing(true);
    try {
      await api(`/consults/${patient.id}/complete`, {
        method: "POST",
        body: JSON.stringify({
          messages: msgs,
          notes: notes.trim() || undefined,
          callKind: lastCall?.kind,
          callSeconds: lastCall?.seconds,
        }),
      });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      onCompleted(patient.id);
      toast("Consultation completed and saved");
      nav("/appointments");
    } catch (e) {
      toast(e.message);
      setFinishing(false);
    }
  };

  // The button appears only after the prescription is sent, and not during a call.
  const canComplete = sent && !done && !call;

  const rxProps = { rx, setRx: changeRx, nd, setNd, ns, setNs, notes, setNotes: changeNotes, sent, sending, onSend: sendRx, readOnly: done };

  return (
    <div className="grid gap-[22px]">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Avatar>{init(patient.name)}</Avatar>
        <div>
          <h1 className="text-[22px]">{patient.name}</h1>
          <div className="text-[13px] text-t2">{patient.age} yrs · {patient.reason}</div>
          {history.length > 0 && (
            <div className="text-[12px] font-semibold text-navy">
              Returning patient · {history.length} earlier visit{history.length > 1 ? "s" : ""} · last on {fmtDate(history[0].completedAt)}
            </div>
          )}
        </div>
        <Tag tone="nv">{patient.type}{patient.place ? ` · ${patient.place}` : ""}</Tag>
        {done && <Tag tone="ok">completed</Tag>}
        <span className="flex-1" />
        <IconBtn icon="history" label="Past visits" active={panel === "history"} badge={history.length} onClick={() => toggle("history")} />
        <IconBtn icon="records" label="Reports & lab tests" active={panel === "records"} badge={REPORTS.length + LABS.length} onClick={() => toggle("records")} />
        {/* Prescription becomes an icon only while a call is running */}
        {call && <IconBtn icon="rx" label="E-prescription" active={panel === "rx"} badge={rx.length} onClick={() => toggle("rx")} />}
        {/* Calls only exist for video appointments. Onsite visits have no call buttons. */}
        {!onsite && !done && (
          <>
            <Btn variant="ghost" size="sm" disabled={!!call} onClick={() => start("Video")}>Video</Btn>
            <Btn variant="ghost" size="sm" disabled={!!call} onClick={() => start("Voice")}>Voice</Btn>
          </>
        )}
        {canComplete && <Btn size="sm" disabled={finishing} aria-busy={finishing} onClick={complete}>{finishing ? "Saving…" : "Complete consult"}</Btn>}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-[22px]">
        {/* Chat */}
        <div className={neu}>
          <div ref={box} className="flex h-[340px] flex-col gap-3 overflow-auto p-4">
            {!msgs.length && <div className="m-auto text-[13px] text-t2">No messages yet.</div>}
            {msgs.map((m, i) => (
              <div key={i} className={`max-w-[75%] rounded-[14px] px-3.5 py-2.5 ${m.me ? "self-end bg-navy text-white" : "self-start bg-bg shadow-bubble"}`}>{m.t}</div>
            ))}
          </div>
          {!done && (
            <div className="flex items-end gap-3 p-4">
              {/* Enter sends, Shift+Enter adds a new line */}
              <NeuInput area className="flex-1" placeholder="Type a message" value={txt} onChange={(e) => setTxt(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <Btn size="lg" disabled={!txt.trim()} onClick={send}>Send</Btn>
            </div>
          )}
        </div>

        {/* Call (or inline prescription when there is no call) */}
        {call ? <CallPanel call={call} patient={patient} onEnd={end} /> : <RxPanel {...rxProps} />}

        {/* Side cards open in their own card, never over the call */}
        {panel === "history" && <HistoryPanel history={history} onClose={() => setPanel(null)} />}
        {panel === "records" && <ReportsPanel onClose={() => setPanel(null)} />}
        {panel === "rx" && <RxPanel {...rxProps} onClose={() => setPanel(null)} />}
      </div>
    </div>
  );
}