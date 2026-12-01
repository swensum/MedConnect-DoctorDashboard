import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { init } from "../components/data";
import { Avatar, Btn, Chip, Tag, neu } from "../components/ui";
import { api } from "../supabase";

const FILTERS = ["all", "pending", "upcoming", "completed", "declined"];
const TONE = { upcoming: "ok", completed: "nv", declined: "bad", pending: "" };

export default function Appointments({ appts, setAppts, toast }) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState("all");
  const [busyId, setBusyId] = useState(null); // blocks double clicks while a request is running

  const set = async (id, status, msg) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await api(`/appointments/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      qc.invalidateQueries({ queryKey: ["dashboard"] }); // dashboard numbers are outdated now
      setAppts((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
      toast(msg);
    } catch (e) {
      toast(e.message);
    }
    setBusyId(null);
  };

  const count = (k) => (k === "all" ? appts.length : appts.filter((a) => a.status === k).length);
  const list = appts.filter((a) => f === "all" || a.status === f);

  return (
    <div className="grid gap-[22px]">
      <h1 className="text-2xl">Appointments</h1>
      <div className="flex flex-wrap items-center gap-3">
        {FILTERS.map((k) => (
          <Chip key={k} on={f === k} onClick={() => setF(k)}>
            {k[0].toUpperCase() + k.slice(1)}<span className="ml-1.5 opacity-70">· {count(k)}</span>
          </Chip>
        ))}
      </div>
      {!list.length && <div className={`${neu} p-5 text-[13px] text-t2`}>No {f === "all" ? "" : f + " "}appointments yet.</div>}
      {list.map((a) => (
        <div key={a.id} className={`${neu} flex flex-wrap items-center gap-3 p-5`}>
          <Avatar>{init(a.name)}</Avatar>
          <div className="min-w-40 flex-1">
            <div className="font-semibold">{a.name}, {a.age}</div>
            <div className="text-[13px] text-t2">{a.reason}</div>
          </div>
          <Tag tone="nv">{a.type}{a.place ? ` · ${a.place}` : ""} · {a.time}</Tag>
          {a.status === "completed" ? (
            <Tag tone="nv">
              <span className="flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-3.5 text-ok">
                  <path d="M5 12l5 5 9-9" />
                </svg>
                completed
              </span>
            </Tag>
          ) : (
            <Tag tone={TONE[a.status]}>{a.status}</Tag>
          )}
          {a.status === "pending" && (
            <>
              <Btn size="sm" disabled={!!busyId} onClick={() => set(a.id, "upcoming", "Appointment accepted")}>Accept</Btn>
              <Btn variant="bad" size="sm" disabled={!!busyId} onClick={() => set(a.id, "declined", "Appointment declined")}>Decline</Btn>
            </>
          )}
          {a.status === "upcoming" && <Btn size="sm" onClick={() => nav("/consult/" + a.id)}>Start consult</Btn>}
          {a.status === "completed" && <Btn variant="ghost" size="sm" onClick={() => nav("/consult/" + a.id)}>View visit</Btn>}
        </div>
      ))}
    </div>
  );
}