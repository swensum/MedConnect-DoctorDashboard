import { api, supabase } from "./supabase";

const MAX_PICK = 10 * 1024 * 1024; // what the doctor may pick; we shrink it before upload

// Phone photos are 3-8 MB. Crop to a centred square and shrink to 512x512 JPEG (~50-100 KB).
async function shrink(file, side = 512) {
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    throw new Error("Could not read this image. Try a JPG or PNG.");
  }
  const s = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  canvas.getContext("2d").drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, side, side);
  bmp.close?.();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process image"))), "image/jpeg", 0.85)
  );
}

// Returns { photoPath, photoUrl }
export async function uploadPhoto(file) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > MAX_PICK) throw new Error("Image must be under 10 MB");

  const blob = await shrink(file);

  // 1. ask our backend for permission and a one-time upload link
  const { path, token } = await api("/profile/photo/upload-url", {
    method: "POST",
    body: JSON.stringify({ contentType: "image/jpeg", size: blob.size }),
  });
  // 2. send the file straight to the public "avatars" bucket
  const { error } = await supabase.storage.from("avatars").uploadToSignedUrl(path, token, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  // 3. tell our backend, which saves the path and deletes the old photo
  return api("/profile/photo", { method: "POST", body: JSON.stringify({ path }) });
}

export const removePhoto = () => api("/profile/photo", { method: "DELETE" });