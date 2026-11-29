import { useEffect, useState } from "react";
import { init } from "./data";

/** Fills its parent. Shows the uploaded photo, or the doctor's initials. */
export default function DoctorPhoto({ me, textCls = "text-sm" }) {
  const [bad, setBad] = useState(false);
  useEffect(() => { setBad(false); }, [me.photoUrl]);

  if (me.photoUrl && !bad) {
    return <img src={me.photoUrl} alt={`Dr. ${me.fullName}`} onError={() => setBad(true)} className="size-full object-cover" />;
  }
  return (
    <span className={`grid size-full place-items-center bg-navy font-display font-bold text-white ${textCls}`}>
      {init(me.fullName || "Dr")}
    </span>
  );
}