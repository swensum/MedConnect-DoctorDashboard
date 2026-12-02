import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";

const router = Router();

const appointmentSchema = z
  .object({
    patientName: z.string().trim().min(2).max(80),
    patientId: z.string().uuid().optional(), // the patient's user id. Needed for visit history.
    age: z.number().int().min(0).max(120).optional(),
    reason: z.string().trim().max(200).optional(),
    type: z.enum(["Video", "Onsite"]).default("Video"),
    place: z.string().trim().min(2).max(100).optional(), // clinic or hospital, for Onsite
    startsAt: z.coerce.date(),
  })
  .refine((d) => d.type !== "Onsite" || d.place, {
    message: "Onsite appointments need a place",
    path: ["place"],
  });

// "pending" is missing on purpose: nothing can go BACK to pending.
const statusSchema = z.object({
  status: z.enum(["upcoming", "declined", "completed"]),
});

// For each new status: which CURRENT statuses are allowed to move to it.
//   pending  -> upcoming   (accept)
//   pending  -> declined   (decline)
//   upcoming -> completed  (visit finished)
// declined and completed are final.
const ALLOWED_FROM = {
  upcoming: ["pending"],
  declined: ["pending"],
  completed: ["upcoming"],
};

router.get("/", async (req, res) => {
  const appointments = await prisma.appointment.findMany({
    where: { doctorId: req.user.id },
    orderBy: { startsAt: "asc" },
  });
  res.json(appointments);
});

router.post("/", async (req, res) => {
  const result = appointmentSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      error: "Invalid data",
      details: result.error.flatten().fieldErrors,
    });
  }

  const appointment = await prisma.appointment.create({
    data: { ...result.data, doctorId: req.user.id },
  });
  res.status(201).json(appointment);
});

router.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Invalid id" });
  }

  const result = statusSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      error: "Invalid data",
      details: result.error.flatten().fieldErrors,
    });
  }
  const next = result.data.status;

  // One atomic command: it only matches if the row belongs to this doctor
  // AND its current status is one that may move to `next`.
  const { count } = await prisma.appointment.updateMany({
    where: { id, doctorId: req.user.id, status: { in: ALLOWED_FROM[next] } },
    // a declined appointment gives its time slot back to other patients
    data: { status: next, ...(next === "declined" && { slotKey: null }) },
  });

  if (count === 0) {
    // Nothing changed. Was the row missing, or was the move not allowed?
    const current = await prisma.appointment.findFirst({
      where: { id, doctorId: req.user.id },
      select: { status: true },
    });
    if (!current) return res.status(404).json({ error: "Appointment not found" });
    return res.status(409).json({ error: `A ${current.status} appointment cannot be changed to ${next}` });
  }

  const appointment = await prisma.appointment.findUnique({ where: { id } });
  res.json(appointment);
});

export default router;