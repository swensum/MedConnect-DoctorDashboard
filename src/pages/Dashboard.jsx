import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../supabase";
import { init } from "../components/data";
import DoctorPhoto from "../components/DoctorPhoto";
import { Avatar, Btn, Tag, inset, neu } from "../components/ui";

/* ---------- helpers ---------- */
const EMPTY = { stats: { today: 0, pending: 0, upcoming: 0, patients: 0 }, week: [], types: {}, statuses: {}, recent: [] };

const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.round(h / 24)} d ago`;
};

/* ---------- chart helpers (pure SVG/CSS, fill their parent) ---------- */
function Spark({ data, up = true }) {
  const max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - ((v - min) / (max - min || 1)) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" className={`h-7 w-20 shrink-0 ${up ? "stroke-ok" : "stroke-bad"}`} preserveAspectRatio="none" fill="none">
      <polyline points={pts} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Donut({ parts }) {
  const total = parts.reduce((s, p) => s + p.v, 0) || 1, C = 2 * Math.PI * 40;
  const real = parts.reduce((s, p) => s + p.v, 0);
  let off = 0;
  return (
    <div className="flex h-full flex-wrap items-center justify-center gap-5">
      <div className="relative size-28 shrink-0">
        <svg viewBox="0 0 100 100" className="-rotate-90">
          <circle cx="50" cy="50" r="40" fill="none" className="stroke-muted/30" strokeWidth="14" />
          {parts.map((p) => {
            const len = (p.v / total) * C;
            const el = <circle key={p.k} cx="50" cy="50" r="40" fill="none" className={p.cls} strokeWidth="14" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} />;
            off += len; return el;
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div><b className="block font-display text-xl text-navy">{real}</b><span className="text-[10px] text-t2">total</span></div>
        </div>
      </div>
      <div className="grid gap-2 text-[13px]">
        {parts.map((p) => (
          <div key={p.k} className="flex items-center gap-2.5">
            <i className={`size-3 rounded-full ${p.dot}`} /><span className="w-11 text-t2">{p.k}</span><b className="text-navy">{p.v}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

function Bars({ data }) {
  const max = Math.max(1, ...data.map((d) => d[1])); // never divide by 0
  return (
    <div className="flex h-full min-h-40 items-end gap-2.5">
      {data.map(([d, v], i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
          <span className="text-[11px] font-semibold text-navy">{v}</span>
          <div className={`${inset} flex w-full flex-1 items-end p-1`}>
            <div className={`w-full rounded-md ${i === data.length - 1 ? "bg-navy" : "bg-muted"}`} style={{ height: `${(v / max) * 100}%` }} />
          </div>
          <span className="text-[11px] text-t2">{d}</span>
        </div>
      ))}
    </div>
  );
}

function StatusList({ counts }) {
  const rows = [["Pending", "pending", "bg-muted"], ["Upcoming", "upcoming", "bg-ok"], ["Completed", "completed", "bg-navy"], ["Declined", "declined", "bg-bad"]];
  const total = rows.reduce((s, [, k]) => s + (counts[k] ?? 0), 0) || 1;
  return (
    <div className="grid h-full content-center gap-4">
      {rows.map(([label, k, cls]) => {
        const v = counts[k] ?? 0;
        return (
          <div key={k}>
            <div className="mb-1.5 flex justify-between text-[13px]"><span className="text-t2">{label}</span><b className="text-navy">{v}</b></div>
            <div className={`${inset} h-3 overflow-hidden rounded-full`}>
              <div className={`h-full rounded-full ${cls}`} style={{ width: `${(v / total) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- cards ---------- */
const Card = ({ title, action, children, className = "" }) => (
  <section className={`${neu} flex min-h-0 flex-col overflow-hidden p-5 ${className}`}>
    <div className="mb-3 flex shrink-0 items-center gap-3">
      <h3 className="text-base">{title}</h3><span className="flex-1" />{action}
    </div>
    <div className="min-h-0 flex-1 overflow-auto">{children}</div>
  </section>
);

function DoctorCard({ me }) {
  return (
    <section className="relative min-h-[240px] overflow-hidden rounded-[18px] bg-navy shadow-neu">
      <div className="absolute inset-0"><DoctorPhoto me={me} textCls="text-6xl" /></div>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/40 to-transparent p-4 pt-16 text-white">
        <div className="min-w-0">
          <div className="truncate font-display text-lg font-bold">Dr. {me.fullName}</div>
          <div className="truncate text-[13px] opacity-90">{me.specialization}</div>
        </div>
        {me.fee != null && <span className="shrink-0 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-navy">Rs {me.fee}</span>}
      </div>
    </section>
  );
}

/* ---------- page ---------- */
export default function Dashboard({ appts, me }) {
  const nav = useNavigate();
  // Numbers are counted by the database (GET /dashboard), not by React.
  // useQuery keeps the last answer in memory, so coming back to this page shows it instantly
  // and refreshes it quietly in the background.
  const { data, isError } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api("/dashboard"),
    staleTime: 30_000,       // within 30 s, reuse the saved answer
    refetchInterval: 30_000, // polling: ask again every 30 s while this page is open
  });
  const failed = isError && !data; // only show the error if there is nothing to show

  const d = data ?? EMPTY;
  const now = new Date();
  const todays = appts.filter((a) => new Date(a.startsAt).toDateString() === now.toDateString());
  const up = appts.filter((a) => a.status === "upcoming" && new Date(a.startsAt) >= now);
  const pen = appts.filter((a) => a.status === "pending");

  const h = now.getHours();
  const greet = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  const first = (me.fullName || "").split(" ")[0];
  const today = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  const tone = { upcoming: "bg-ok", completed: "bg-sky-300", declined: "bg-bad", pending: "bg-white" };
  const dot = (s) => (s === "upcoming" ? "bg-ok" : s === "completed" ? "bg-navy" : s === "declined" ? "bg-bad" : "bg-muted");
  const count = (t) => d.types[t] ?? 0;
  const weekTotal = d.week.reduce((s, x) => s + x[1], 0);

  const stats = [
    ["Today", d.stats.today, d.week.map((x) => x[1]), true],
    ["Pending", d.stats.pending, null, false],
    ["Upcoming", d.stats.upcoming, null, true],
    ["Patients", d.stats.patients, null, true],
  ];

  return (
    <div className="grid gap-5 xl:h-full xl:grid-rows-[auto_minmax(0,1fr)]">
      {/* Top strip: greeting + stats */}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div>
          <div className="text-[13px] text-t2">{today}</div>
          <h1 className="text-2xl">{greet}, Dr. {first}</h1>
        </div>
        <span className="flex-1" />
        <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-4 xl:flex xl:w-auto">
          {stats.map(([l, v, spark, good]) => (
            <div key={l} className={`${neu} flex items-center gap-3 px-4 py-2.5`}>
              <div>
                <div className="text-[11px] text-t2">{l}</div>
                <b className="block font-display text-xl font-bold leading-tight text-navy">{v}</b>
              </div>
              {spark && spark.length > 1 && <Spark data={spark} up={good} />}
            </div>
          ))}
        </div>
        {failed && <div className="w-full text-[13px] text-bad" role="alert">Could not load statistics. Check that the server is running.</div>}
      </div>

      {/* Bento grid: fits the screen on xl */}
      <div className="grid gap-5 xl:min-h-0 xl:grid-cols-12 xl:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="xl:col-span-3 xl:col-start-1 xl:row-start-1 xl:min-h-0 [&>section]:h-full">
          <DoctorCard me={me} />
        </div>

        <Card title="Next up" className="xl:col-span-3 xl:col-start-1 xl:row-start-2"
          action={<Btn variant="ghost" size="sm" onClick={() => nav("/consult")}>Start</Btn>}>
          {!up.length && <div className="text-[13px] text-t2">No confirmed appointments.</div>}
          {up.slice(0, 4).map((a) => (
            <div key={a.id} className="flex items-center gap-3 py-2">
              <Avatar>{init(a.name)}</Avatar>
              <div className="min-w-0 flex-1"><div className="truncate font-semibold">{a.name}</div><div className="truncate text-[12px] text-t2">{a.reason}</div></div>
              <Tag tone="nv">{a.time}</Tag>
            </div>
          ))}
        </Card>

        <Card title="Appointment status" className="xl:col-span-3 xl:col-start-4 xl:row-start-1"
          action={<Tag tone="nv">{Object.values(d.statuses).reduce((s, n) => s + n, 0)} total</Tag>}>
          <StatusList counts={d.statuses} />
        </Card>

        <Card title="Last 7 days" className="xl:col-span-3 xl:col-start-7 xl:row-start-1"
          action={<Tag tone="nv">{weekTotal} total</Tag>}>
          <Bars data={d.week} />
        </Card>

        <Card title="Today's timeline" className="xl:col-span-4 xl:col-start-4 xl:row-start-2"
          action={<Btn variant="ghost" size="sm" onClick={() => nav("/appointments")}>See all</Btn>}>
          {!todays.length && <div className="text-[13px] text-t2">No appointments today.</div>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-3">
            {todays.map((a) => (
              <div key={a.id} className={`${inset} flex flex-col justify-between gap-1 p-3`}>
                <div className="flex items-center gap-2">
                  <i className={`size-2.5 shrink-0 rounded-full ${dot(a.status)}`} />
                  <span className="text-[12px] font-bold text-navy">{a.time}</span>
                </div>
                <div className="truncate text-[13px] font-semibold">{a.name}</div>
                <div className="truncate text-[11px] text-t2">{a.type}{a.place ? ` · ${a.place}` : ""}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Types" className="xl:col-span-2 xl:col-start-8 xl:row-start-2">
          <Donut parts={[
            { k: "Video", v: count("Video"), cls: "stroke-navy", dot: "bg-navy" },
            { k: "Onsite", v: count("Onsite"), cls: "stroke-ok", dot: "bg-ok" },
          ]} />
        </Card>

        {/* Tall dark card */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-[18px] bg-navy p-5 text-white shadow-neu xl:col-span-3 xl:col-start-10 xl:row-span-2 xl:row-start-1">
          <div className="mb-3 flex shrink-0 items-center gap-3">
            <h3 className="font-display text-base font-bold text-white">Requests awaiting reply</h3>
            <span className="flex-1" />
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold">{pen.length}</span>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            {!pen.length && <div className="text-[13px] text-white/70">All caught up. New requests appear here.</div>}
            {pen.map((a) => (
              <div key={a.id} className="flex items-center gap-3 py-2">
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 font-display text-sm font-bold">{init(a.name)}</div>
                <div className="min-w-0 flex-1"><div className="truncate font-semibold">{a.name}</div><div className="text-[12px] text-white/70">{a.type} · {a.time}</div></div>
                <button onClick={() => nav("/appointments")} className="cursor-pointer rounded-xl bg-white px-3 py-1.5 text-[13px] font-bold text-navy transition active:scale-95">Review</button>
              </div>
            ))}

            <div className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-white/60">Recent bookings</div>
            {!d.recent.length && <div className="text-[13px] text-white/70">Nothing yet.</div>}
            {d.recent.map((r) => (
              <div key={r.id} className="flex items-start gap-3 py-1.5">
                <i className={`mt-1.5 size-2 shrink-0 rounded-full ${tone[r.status] ?? "bg-white"}`} />
                <span className="flex-1 text-[13px] leading-snug">{r.patientName} · {r.status}</span>
                <span className="shrink-0 text-[11px] text-white/60">{ago(r.createdAt)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}