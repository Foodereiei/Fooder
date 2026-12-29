export async function uploadPhoto(path: string, blob: Blob): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("ตั้งค่าระบบไม่ครบ");
  }

  const response = await fetch(`${url}/storage/v1/object/photos/${path}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "image/jpeg",
    },
    body: blob,
  });
  if (!response.ok) {
    throw new Error("อัปโหลดรูปไม่สำเร็จ");
  }
}
