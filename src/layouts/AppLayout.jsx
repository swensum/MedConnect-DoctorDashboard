import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { Logo } from "../components/ui";
import DoctorPhoto from "../components/DoctorPhoto";
import { uploadPhoto, removePhoto } from "../photo";

const Icon = ({ children, cls = "size-[22px]" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${cls} shrink-0`}>
    {children}
  </svg>
);

const ICONS = {
  home: (<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>),
  calendar: (<><rect x="3" y="4" width="18" height="18" rx="2.5" /><path d="M16 2v4M8 2v4M3 10h18" /></>),
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  clock: (<><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>),
  bell: (<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></>),
  logout: (<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></>),
  camera: (<><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></>),
  trash: (<><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /></>),
};

const NAV = [
  ["/", "Home", "home"],
  ["/appointments", "Appointments", "calendar"],
  ["/consult", "Consults", "chat"],
  ["/availability", "Availability", "clock"],
];

const roundBtn =
  "relative grid size-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full bg-bg text-navy shadow-neu-s transition active:scale-95 active:shadow-press motion-reduce:transition-none";

function TopNav() {
  const { pathname } = useLocation();
  const activeIdx = NAV.findIndex(([to]) =>
    to === "/" ? pathname === "/" : pathname.startsWith(to)
  );
  const [hover, setHover] = useState(null);
  const [pill, setPill] = useState({ x: 0, w: 0 });
  const [animate, setAnimate] = useState(false);
  const refs = useRef([]);
  const target = hover ?? activeIdx;

  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[target];
      if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [target]);

  // enable the slide transition only after the first placement (no slide-in from 0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <nav
      className="relative hidden items-center gap-1 rounded-full bg-bg p-1.5 shadow-neu-s min-[821px]:flex"
      aria-label="Main"
      onMouseLeave={() => setHover(null)}
    >
      {/* sliding pill */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-1.5 left-0 rounded-full bg-navy shadow-chip-on motion-reduce:transition-none ${
          animate ? "transition-[transform,width] duration-300 ease-out" : ""
        } ${target < 0 ? "opacity-0" : "opacity-100"}`}
        style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}
      />
      {NAV.map(([to, label], i) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          ref={(el) => (refs.current[i] = el)}
          onMouseEnter={() => setHover(i)}
          onFocus={() => setHover(i)}
          onBlur={() => setHover(null)}
          className={`relative z-10 cursor-pointer rounded-full px-5 py-2.5 text-sm font-semibold transition-colors duration-300 motion-reduce:transition-none ${
            i === target ? "text-white" : "text-navy/70"
          }`}
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function ProfileMenu({ me, onLogout, onMeUpdate, toast }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const pick = useRef(null);

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, []);

  const change = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      onMeUpdate(await uploadPhoto(file)); // { photoPath, photoUrl }
      toast("Photo updated");
    } catch (e) {
      toast(e.message || "Upload failed");
    }
    setBusy(false);
  };

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      onMeUpdate(await removePhoto());
      toast("Photo removed");
    } catch (e) {
      toast(e.message || "Could not remove photo");
    }
    setBusy(false);
  };

  const item = "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors disabled:cursor-default disabled:opacity-50";

  return (
    <div ref={ref} className="relative">
      <button className={roundBtn} onClick={() => setOpen(!open)} aria-label="Profile menu" aria-expanded={open}>
        <DoctorPhoto me={me} />
      </button>
      {open && (
        <div className="absolute right-0 top-14 z-20 w-64 rounded-[18px] bg-bg p-3 shadow-neu" role="menu">
          <div className="flex items-center gap-3 p-2">
            <div className="size-12 shrink-0 overflow-hidden rounded-full shadow-av"><DoctorPhoto me={me} /></div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-bold text-navy">Dr. {me.fullName}</div>
              <div className="truncate text-[11px] text-t2">{me.specialization}</div>
            </div>
          </div>
          <div className="my-2 h-px bg-muted/50" />

          <input ref={pick} type="file" accept="image/*" className="hidden"
            onChange={(e) => { change(e.target.files[0]); e.target.value = ""; }} />
          <button role="menuitem" disabled={busy} onClick={() => pick.current.click()} className={`${item} text-navy hover:bg-navy/5`}>
            <Icon cls="size-5">{ICONS.camera}</Icon>{busy ? "Working…" : me.photoUrl ? "Change photo" : "Add photo"}
          </button>
          {me.photoUrl && (
            <button role="menuitem" disabled={busy} onClick={remove} className={`${item} text-navy hover:bg-navy/5`}>
              <Icon cls="size-5">{ICONS.trash}</Icon>Remove photo
            </button>
          )}

          <div className="my-2 h-px bg-muted/50" />
          <button role="menuitem" onClick={onLogout} className={`${item} text-bad hover:bg-bad/10`}>
            <Icon cls="size-5">{ICONS.logout}</Icon>Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function AppLayout({ me, onLogout, onMeUpdate, toast }) {
  return (
    <div className="flex h-screen flex-col">
      <header className="z-10 flex shrink-0 items-center gap-3 px-4 pb-6 pt-3 min-[821px]:px-8 min-[821px]:pb-8 min-[821px]:pt-4">
        <div className="flex items-center gap-3">
          <Logo size={42} />
          <span className="font-display text-xl font-bold tracking-tight text-navy">MedConnect</span>
        </div>

        <span className="flex-1" />

        <TopNav />

        <div className="flex items-center gap-3 min-[821px]:ml-2">
          <button className={roundBtn} aria-label="Notifications">
            <Icon>{ICONS.bell}</Icon>
            <i className="absolute right-2.5 top-2.5 size-2.5 rounded-full bg-bad ring-2 ring-bg" />
          </button>
          <ProfileMenu me={me} onLogout={onLogout} onMeUpdate={onMeUpdate} toast={toast} />
        </div>
      </header>

      <main className="min-h-0 min-w-0 flex-1 overflow-auto px-4 pb-[100px] min-[821px]:px-8 min-[821px]:pb-6"><Outlet /></main>

      {/* Mobile bottom tabs */}
      <nav className="fixed inset-x-3.5 bottom-3.5 z-[5] flex justify-around rounded-[18px] bg-bg p-2 shadow-neu min-[821px]:hidden" aria-label="Main mobile">
        {NAV.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === "/"} aria-label={label}
            className={({ isActive }) =>
              `flex cursor-pointer items-center gap-2 rounded-[14px] px-3.5 py-3 font-semibold transition-colors ${
                isActive ? "bg-navy text-white shadow-neu-s" : "text-navy/70"
              }`}>
            {({ isActive }) => (<><Icon>{ICONS[icon]}</Icon>{isActive && <span>{label}</span>}</>)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}