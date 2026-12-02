import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { photoUrl } from "../lib/photoUrl.js";
import { npDateString } from "../lib/time.js";
import { slotsFor } from "../lib/slots.js";

// Everything the PATIENT app calls lives under /patient.
// requireAuth (in app.js) already proved WHO is calling. Now we check WHICH ROLE.
const router = Router();

const bad = (res, result) =>
  res.status(400).json({ error: "Invalid data", details: result.error.flatten().fieldErrors });

// Role check: a patient is someone who has a Patient row.
async function requirePatient(req, res, next) {
  const patient = await prisma.patient.findUnique({ where: { id: req.user.id } });
  if (!patient) return res.status(403).json({ error: "Complete your patient profile first" });
  req.patient = patient;
  next();
}

/* ---------- patient profile ---------- */
const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  age: z.number().int().min(0).max(120).optional(),
});

router.get("/profile", async (req, res) => {
  const patient = await prisma.patient.findUnique({ where: { id: req.user.id } });
  if (!patient) return res.status(404).json({ error: "No patient profile yet" });
  res.json(patient);
});

router.put("/profile", async (req, res) => {
  const result = profileSchema.safeParse(req.body);
  if (!result.success) return bad(res, result);

  const patient = await prisma.patient.upsert({
    where: { id: req.user.id },
    create: { id: req.user.id, phone: req.user.phone, ...result.data },
    update: result.data,
  });
  res.json(patient);
});

/* ---------- browse doctors ---------- */
router.get("/doctors", async (_req, res) => {
  const doctors = await prisma.doctor.findMany({
    // only verified doctors who have set up a schedule
    where: { kycStatus: "APPROVED", sessions: { some: {} } },
    orderBy: { fullName: "asc" },
    take: 50,
    select: {
      id: true, fullName: true, specialization: true, experienceYears: true,
      photoPath: true, fee: true, videoFee: true, onsiteFee: true,
    },
  });
  // never expose phone number, license number or documents
  res.json(doctors.map(({ photoPath, ...d }) => ({ ...d, photoUrl: photoUrl(photoPath) })));
});

/* ---------- free slots of one doctor on one date ---------- */
router.get("/doctors/:id/slots", async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(req.query.date);
  if (!id.success || !date.success) return res.status(400).json({ error: "Use /doctors/:id/slots?date=YYYY-MM-DD" });

  const doctor = await prisma.doctor.findFirst({ where: { id: id.data, kycStatus: "APPROVED" } });
  if (!doctor) return res.status(404).json({ error: "Doctor not found" });

  res.json({ slotMinutes: doctor.slotMinutes, slots: await slotsFor(doctor, date.data) });
});

/* ---------- book a slot ---------- */
// The patient sends ONLY: which doctor, which time, why.
// Type, place and fee come from the doctor's schedule on the server, never from the patient.
const bookSchema = z.object({
  doctorId: z.string().uuid(),
  startsAt: z.coerce.date(),
  reason: z.string().trim().max(200).optional(),
});

router.post("/appointments", requirePatient, async (req, res) => {
  const result = bookSchema.safeParse(req.body);
  if (!result.success) return bad(res, result);
  const { doctorId, startsAt, reason } = result.data;

  const doctor = await prisma.doctor.findFirst({ where: { id: doctorId, kycStatus: "APPROVED" } });
  if (!doctor) return res.status(404).json({ error: "Doctor not found" });

  // Is this really one of the doctor's FREE slots, right now?
  const slots = await slotsFor(doctor, npDateString(startsAt));
  const slot = slots.find((s) => s.startsAt.getTime() === startsAt.getTime());
  if (!slot) return res.status(409).json({ error: "That time is not available" });

  try {
    const appointment = await prisma.appointment.create({
      data: {
        doctorId,
        patientId: req.patient.id,
        patientName: req.patient.name,
        age: req.patient.age,
        reason,
        startsAt,
        type: slot.type,
        place: slot.place, // copied: a later schedule change must not rewrite old appointments
        fee: slot.fee,     // copied: this is what earnings will be calculated from
        status: "pending",
        // "slotKey" is UNIQUE. If two patients book the same slot at the same instant,
        // the database lets only one through. A declined appointment sets it to null.
        slotKey: `${doctorId}|${startsAt.toISOString()}`,
      },
      select: { id: true, startsAt: true, type: true, place: true, fee: true, status: true },
    });
    res.status(201).json(appointment);
  } catch (e) {
    if (e.code === "P2002") return res.status(409).json({ error: "Someone just booked that time" });
    throw e;
  }
});

/* ---------- my bookings ---------- */
router.get("/appointments", requirePatient, async (req, res) => {
  const rows = await prisma.appointment.findMany({
    where: { patientId: req.patient.id },
    orderBy: { startsAt: "desc" },
    take: 50,
    select: {
      id: true, doctorId: true, startsAt: true, type: true, place: true, fee: true, reason: true, status: true,
      // the patient sees the prescription, NOT the doctor's private notes
      consultation: { select: { prescription: true, prescriptionSentAt: true } },
    },
  });

  const doctors = await prisma.doctor.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.doctorId))] } },
    select: { id: true, fullName: true, specialization: true },
  });
  const byId = Object.fromEntries(doctors.map((d) => [d.id, d]));

  res.json(rows.map(({ doctorId, ...r }) => ({ ...r, doctor: byId[doctorId] ?? null })));
});

export default router;