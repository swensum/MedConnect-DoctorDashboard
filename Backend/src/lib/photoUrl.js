import { supabase } from "./supabase.js";

// The "avatars" bucket is public, so a photo's URL can be built from its path.
export const photoUrl = (path) =>
  path ? supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl : null;