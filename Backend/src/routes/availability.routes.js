import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

const router = Router();

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; // index = the "day" column (0 = Mon)
const pad = (n) => String(n).padStart(2, "0");
const minutes = (t) => { const [h, m] = t.split(":"); return +h * 60 + +m; }; // "10:30" -> 630
const clock = (n) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;             // 630 -> "10:30"

/* ---------- GET /availability -> the doctor's saved week ---------- */
router.get("/", async (req, res) => {
  const [doctor, sessions] = await Promise.all([
    prisma.doctor.findUnique({ where: { id: req.user.id } }),
    prisma.availabilitySession.findMany({
      where: { doctorId: req.user.id },
      orderBy: [{ day: "asc" }, { fromMin: "asc" }],
    }),
  ]);
  if (!doctor) return res.status(404).json({ error: "Doctor not found" });

  const days = Object.fromEntries(DAYS.map((d) => [d, []]));
  for (const s of sessions) {
    days[DAYS[s.day]].push({ type: s.type, from: clock(s.fromMin), to: clock(s.toMin), place: s.place ?? "" });
  }

  res.json({
    slotMinutes: doctor.slotMinutes,
    // until the doctor sets their own, start from the fee typed in the KYC form
    videoFee: doctor.videoFee ?? doctor.fee,
    onsiteFee: doctor.onsiteFee ?? doctor.fee,
    days,
  });
});

/* ---------- PUT /availability -> REPLACE the whole week ---------- */
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/); // "HH:MM"
const sessionSchema = z.object({
  type: z.enum(["video", "clinic", "hospital"]),
  from: time,
  to: time,
  place: z.string().trim().max(100).optional(),
});
const fee = z.number().int().min(0).max(100000).nullable();

const weekSchema = z.object({
  slotMinutes: z.union([z.literal(15), z.literal(20), z.literal(30)]),
  videoFee: fee,
  onsiteFee: fee,
  days: z.object(Object.fromEntries(DAYS.map((d) => [d, z.array(sessionSchema).max(10)]))),
});

router.put("/", async (req, res) => {
  const result = weekSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ error: "Invalid data", details: result.error.flatten().fieldErrors });
  }
  const { slotMinutes, videoFee, onsiteFee, days } = result.data;
  const fail = (msg) => res.status(400).json({ error: msg });

  // Business rules. The shape was checked above; now check that the schedule makes sense.
  const rows = [];
  for (const [dayIndex, d] of DAYS.entries()) {
    const list = days[d]
      .map((s) => ({ ...s, fromMin: minutes(s.from), toMin: minutes(s.to) }))
      .sort((a, b) => a.fromMin - b.fromMin);

    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.toMin <= s.fromMin) return fail(`${d}: end time must be after start time`);
      if (s.toMin - s.fromMin < slotMinutes) return fail(`${d}: a session must be at least ${slotMinutes} minutes long`);

      const place = s.type === "video" ? null : s.place?.trim();
      if (s.type !== "video" && (!place || place.length < 2)) return fail(`${d}: add the ${s.type} name`);

      if (i > 0 && s.fromMin < list[i - 1].toMin) return fail(`${d}: two sessions overlap`);

      rows.push({ doctorId: req.user.id, day: dayIndex, type: s.type, fromMin: s.fromMin, toMin: s.toMin, place });
    }
  }

  // One transaction: delete the old week, insert the new one, save the settings.
  // If anything fails, nothing changes, so the doctor can never end up with half a schedule.
  await prisma.$transaction([
    prisma.availabilitySession.deleteMany({ where: { doctorId: req.user.id } }),
    prisma.availabilitySession.createMany({ data: rows }),
    prisma.doctor.update({ where: { id: req.user.id }, data: { slotMinutes, videoFee, onsiteFee } }),
  ]);

  res.json({ ok: true });
});

export default router;