import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { supabase } from "../lib/supabase.js";
import { photoUrl } from "../lib/photoUrl.js";

const router = Router();
const BUCKET = "avatars"; 

const bad = (res, result) =>
  res.status(400).json({ error: "Invalid data", details: result.error.flatten().fieldErrors });

/* ---------- 1. ask for a one-time upload link ---------- */
const uploadSchema = z.object({
  contentType: z.literal("image/jpeg"), 
  size: z.number().int().min(1).max(2 * 1024 * 1024),
});

router.post("/photo/upload-url", async (req, res) => {
  const result = uploadSchema.safeParse(req.body);
  if (!result.success) return bad(res, result);

  const path = `${req.user.id}/photo-${randomUUID()}.jpg`;

  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error) {
    console.error(error);
    return res.status(500).json({ error: "Could not create upload link" });
  }
  res.json({ path: data.path, token: data.token });
});

/* ---------- 2. save the photo after it was uploaded ---------- */
router.post("/photo", async (req, res) => {
  const result = z.object({ path: z.string().min(1).max(300) }).safeParse(req.body);
  if (!result.success) return bad(res, result);

  const { path } = result.data;
  // only files inside the caller's own folder
  if (!path.startsWith(`${req.user.id}/`) || path.includes("..")) {
    return res.status(400).json({ error: "Invalid file path" });
  }

  // make sure the file really exists in the bucket
  const name = path.slice(req.user.id.length + 1);
  const { data: files } = await supabase.storage.from(BUCKET).list(req.user.id, { search: name });
  if (!files?.some((f) => f.name === name)) {
    return res.status(400).json({ error: "File was not uploaded" });
  }

  const doctor = await prisma.doctor.findUnique({ where: { id: req.user.id } });
  if (!doctor) return res.status(404).json({ error: "Doctor not found" });

  await prisma.doctor.update({ where: { id: req.user.id }, data: { photoPath: path } });

  // delete the previous photo so nothing is left behind
  if (doctor.photoPath && doctor.photoPath !== path) {
    await supabase.storage.from(BUCKET).remove([doctor.photoPath]);
  }
  res.json({ photoPath: path, photoUrl: photoUrl(path) });
});

/* ---------- 3. remove the photo ---------- */
router.delete("/photo", async (req, res) => {
  const doctor = await prisma.doctor.findUnique({ where: { id: req.user.id } });
  if (doctor?.photoPath) {
    await supabase.storage.from(BUCKET).remove([doctor.photoPath]);
    await prisma.doctor.update({ where: { id: req.user.id }, data: { photoPath: null } });
  }
  res.json({ photoPath: null, photoUrl: null });
});

export default router;