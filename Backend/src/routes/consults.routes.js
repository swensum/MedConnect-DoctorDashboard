import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

const router = Router();

const bad = (res, result) =>
  res.status(400).json({ error: "Invalid data", details: result.error.flatten().fieldErrors });

// Loads the appointment ONLY if it belongs to the logged-in doctor.
async function loadAppt(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid id" });

  const appt = await prisma.appointment.findFirst({ where: { id, doctorId: req.user.id } });
  if (!appt) return res.status(404).json({ error: "Appointment not found" });

  req.appt = appt;
  next();
}

/* ---------- GET /consults/:id -> this consult + earlier visits with the same patient ---------- */
router.get("/:id", loadAppt, async (req, res) => {
  const consultation = await prisma.consultation.findUnique({ where: { appointmentId: req.appt.id } });

  // History: this doctor's OWN finished consults with the SAME patient (never other doctors').
  const history = req.appt.patientId
    ? await prisma.consultation.findMany({
        where: {
          doctorId: req.user.id,
          patientId: req.appt.patientId,
          completedAt: { not: null },
          appointmentId: { not: req.appt.id },
        },
        orderBy: { completedAt: "desc" },
        take: 20,
        select: {
          id: true,
          notes: true,
          prescription: true,
          messages: true,
          callKind: true,
          callSeconds: true,
          completedAt: true,
          appointment: { select: { startsAt: true, reason: true, type: true, place: true } },
        },
      })
    : [];

  res.json({ consultation, history });
});

/* ---------- POST /consults/:id/prescription -> save + "send" the prescription ---------- */
const rxSchema = z.object({
  items: z
    .array(z.object({ d: z.string().trim().min(1).max(120), s: z.string().trim().min(1).max(200) }))
    .min(1)
    .max(30),
  notes: z.string().trim().max(2000).optional(),
});

router.post("/:id/prescription", loadAppt, async (req, res) => {
  const result = rxSchema.safeParse(req.body);
  if (!result.success) return bad(res, result);

  if (req.appt.status !== "upcoming") {
    return res.status(409).json({ error: "Only an accepted (upcoming) appointment can get a prescription" });
  }

  const { items, notes } = result.data;
  const consultation = await prisma.consultation.upsert({
    where: { appointmentId: req.appt.id },
    create: {
      appointmentId: req.appt.id,
      doctorId: req.user.id,
      patientId: req.appt.patientId,
      patientName: req.appt.patientName,
      prescription: items,
      notes,
      prescriptionSentAt: new Date(),
    },
    update: { prescription: items, notes, prescriptionSentAt: new Date() }, // sending again overwrites
  });
  res.status(201).json(consultation);
});

/* ---------- POST /consults/:id/complete -> save everything, mark appointment completed ---------- */
const completeSchema = z.object({
  messages: z
    .array(z.object({ me: z.union([z.literal(0), z.literal(1)]), t: z.string().max(2000), at: z.string().max(40).optional() }))
    .max(500),
  notes: z.string().trim().max(2000).optional(),
  callKind: z.enum(["Video", "Voice"]).optional(),
  callSeconds: z.number().int().min(0).max(86400).optional(),
});

router.post("/:id/complete", loadAppt, async (req, res) => {
  const result = completeSchema.safeParse(req.body);
  if (!result.success) return bad(res, result);

  if (req.appt.status !== "upcoming") {
    return res.status(409).json({ error: `A ${req.appt.status} appointment cannot be completed` });
  }

  // The SERVER enforces "prescription first". Hiding the button in React is not security.
  const existing = await prisma.consultation.findUnique({ where: { appointmentId: req.appt.id } });
  if (!existing) return res.status(400).json({ error: "Send the prescription first" });

  const { messages, notes, callKind, callSeconds } = result.data;

  // One transaction: both changes happen, or neither does.
  const saved = await prisma.$transaction(async (tx) => {
    const { count } = await tx.appointment.updateMany({
      where: { id: req.appt.id, doctorId: req.user.id, status: "upcoming" },
      data: { status: "completed" },
    });
    if (count === 0) return null; // someone completed it a moment ago

    return tx.consultation.update({
      where: { appointmentId: req.appt.id },
      data: {
        messages,
        ...(notes !== undefined && { notes }),
        callKind,
        callSeconds,
        completedAt: new Date(),
      },
    });
  });

  if (!saved) return res.status(409).json({ error: "This appointment was already completed" });
  res.json(saved);
});

export default router;