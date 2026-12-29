const TARGET_LONG = 1280;
const TARGET_BYTES = 300 * 1024;

function fit(width: number, height: number): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= TARGET_LONG) return { width, height };
  const scale = TARGET_LONG / long;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("บีบอัดรูปไม่สำเร็จ"))),
      "image/jpeg",
      quality,
    );
  });
}

async function decodeBitmap(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    const heic2any = (await import("heic2any")).default;
    const converted = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.9,
    });
    const jpeg = Array.isArray(converted) ? converted[0] : converted;
    if (!jpeg) throw new Error("แปลงรูป HEIC ไม่สำเร็จ");
    return await createImageBitmap(jpeg, { imageOrientation: "from-image" });
  }
}

export async function compressPhoto(file: File): Promise<Blob> {
  const bitmap = await decodeBitmap(file);
  try {
    const size = fit(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("บีบอัดรูปไม่สำเร็จ");
    context.drawImage(bitmap, 0, 0, size.width, size.height);

    let quality = 0.82;
    let blob = await canvasToBlob(canvas, quality);
    while (blob.size > TARGET_BYTES && quality > 0.4) {
      quality = Math.max(0.4, Math.round((quality - 0.08) * 100) / 100);
      blob = await canvasToBlob(canvas, quality);
    }
    return blob;
  } finally {
    bitmap.close();
  }
}
