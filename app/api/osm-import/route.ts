import { importOsmPlaces } from "@/lib/osm-import";

export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const formData = await request.formData();
  const secret = formData.get("secret");
  const result = await importOsmPlaces(
    typeof secret === "string" ? secret.trim() : "",
  );
  if (result.ok) return Response.json(result);
  const status = result.message === "รหัสนำเข้าไม่ถูกต้อง" ? 401 : 500;
  return Response.json(result, { status });
}
