import { useState, useCallback, useEffect, useRef } from "react";
import { Routes, Route, Navigate, useNavigate, useParams, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase, api } from "./supabase";
import AppLayout from "./layouts/AppLayout";
import Login from "./pages/Login";
import Kyc from "./pages/Kyc";
import Dashboard from "./pages/Dashboard";
import Appointments from "./pages/Appointments";
import Consult from "./pages/Consult";
import Availability from "./pages/Availability";
import Splash from "./pages/Splash";

// Database rows have patientName, but the UI reads name, age, time.
const toUi = (a) => ({
  ...a,
  name: a.patientName,
  age: a.age ?? "–",
  time: new Date(a.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
});

const REFRESH_MS = 30000; // how often appointments are re-checked

// Defined OUTSIDE App so React does not remount it on every App re-render.
function ConsultPage({ appts, setAppts, toast }) {
  const { id } = useParams();
  const p = appts.find((a) => String(a.id) === id);
  if (!p) return <Navigate to="/appointments" replace />;
  return (
    <Consult key={p.id} patient={p} toast={toast}
      onCompleted={(pid) => setAppts((prev) => prev.map((a) => (a.id === pid ? { ...a, status: "completed" } : a)))} />
  );
}

export default function App() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { pathname } = useLocation();

  const [user, setUser] = useState(null);    // phone of the logged-in user
  const [ready, setReady] = useState(false); // true once we know if a session exists
  const [me, setMe] = useState(null);        // doctor row from our backend (GET /me)
  const [appts, setAppts] = useState([]);
  const [t, setT] = useState("");
  const [splash, setSplash] = useState(true);

  const dirtyAt = useRef(0);     // when the doctor last changed an appointment on this screen
  const knownIds = useRef(null); // ids we have already seen, to spot NEW bookings

  const endSplash = useCallback(() => setSplash(false), []);
  const toastTimer = useRef(null);

const toast = (m) => {
  setT(m);
  clearTimeout(toastTimer.current);
  toastTimer.current = setTimeout(() => setT(""), 2200);
};
  const changeAppts = (fn) => { dirtyAt.current = Date.now(); setAppts(fn); };

  const logout = async () => {
    await supabase.auth.signOut(); // really ends the session
    qc.clear();                    // forget the previous user's cached data
    nav("/login");
  };

  const verified = me?.kycStatus === "APPROVED"; // must be ABOVE the effects that use it

  // 1. Restore the session after a refresh, and follow login/logout/token refresh.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user?.phone ?? null);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user?.phone ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // 2. Ask our backend who this doctor is and whether they are verified.
  useEffect(() => {
    if (!user) { setMe(null); return; }
    api("/me")
      .then(setMe)
      .catch(() => { toast("Could not reach the server"); logout(); });
  }, [user]);

  //
  useEffect(() => {
    if (!user || !verified) { setAppts([]); knownIds.current = null; return; }

    let last = 0;
    const load = async (quiet) => {
      const startedAt = Date.now();
      last = startedAt;
      try {
        const rows = (await api("/appointments")).map(toUi);
        if (startedAt < dirtyAt.current) return; // the doctor changed something meanwhile: skip this result

        if (knownIds.current) {
          const fresh = rows.filter((a) => a.status === "pending" && !knownIds.current.has(a.id));
          if (fresh.length) {
            toast(fresh.length === 1 ? `New booking request from ${fresh[0].name}` : `${fresh.length} new booking requests`);
          }
        }
        knownIds.current = new Set(rows.map((a) => a.id));
        setAppts(rows);
      } catch (e) {
        if (!quiet) toast(e.message); // a failed background refresh stays silent
      }
    };

    load(false);
    const refresh = () => {
      if (document.hidden || Date.now() - last < 5000) return; // hidden tab, or just refreshed
      load(true);
    };
    const id = setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [user, verified]);

  const section = pathname.startsWith("/login") ? "login" : pathname.startsWith("/register") ? "register" : "app";
  const firstUp = appts.find((a) => a.status === "upcoming") || appts[0];

  const guardEl = !user ? <Navigate to="/login" replace />
    : !verified ? <Navigate to="/register" replace />
    : <AppLayout me={me} onLogout={logout} toast={toast}
        onMeUpdate={(patch) => setMe((m) => ({ ...m, ...patch }))} />;

  // ---- early returns: keep them AFTER all hooks ----
  if (splash || !ready) return <Splash onDone={endSplash} />;
  if (user && !me) return <div className="grid min-h-screen place-items-center text-t2">Loading…</div>;

  return (
    <>
      <div key={section} className="min-h-screen animate-slide-in overflow-x-clip motion-reduce:animate-none">
        <Routes>
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login onIn={(ph) => { setUser(ph); nav("/"); }} />} />
          <Route path="/register" element={
            !user ? <Navigate to="/login" replace />
              : verified ? <Navigate to="/" replace />
              : <Kyc phone={user} toast={toast} onLogout={logout}
                  status={me.kycStatus} rejectionReason={me.rejectionReason}
                  onRefresh={() => api("/me").then(setMe)}
                  onApproved={() => nav("/")} />
          } />
          <Route element={guardEl}>
            <Route index element={<Dashboard appts={appts} me={me} />} />
            <Route path="appointments" element={<Appointments appts={appts} setAppts={changeAppts} toast={toast} />} />
            <Route path="consult" element={<Navigate to={firstUp ? "/consult/" + firstUp.id : "/appointments"} replace />} />
            <Route path="consult/:id" element={<ConsultPage appts={appts} setAppts={changeAppts} toast={toast} />} />
            <Route path="availability" element={<Availability toast={toast} />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      {t && <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[14px] bg-navy px-5 py-3 text-white" role="status">{t}</div>}
    </>
  );
}