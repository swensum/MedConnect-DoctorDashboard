import { prisma } from "../lib/prisma.js";

/**
 * Authentication: "who are you?"  -> requireAuth
 * Authorization:  "may you do this?" -> requireApproved
 * Only doctors whose KYC was approved may use the working routes.
 * Hiding pages in React is not security, so the SERVER refuses too.
 */
export async function requireApproved(req, res, next) {
  const doctor = await prisma.doctor.findUnique({
    where: { id: req.user.id },
    select: { kycStatus: true },
  });
  if (doctor?.kycStatus !== "APPROVED") {
    return res.status(403).json({ error: "Your account is not verified yet" });
  }
  next();
}