import { EATING_AREA_RING } from "@/lib/eating-area";
import { EatingAreaMap } from "./eating-area-map";
import { OsmImportForm } from "./import-form";

export default function OsmPage() {
  return (
    <main className="osm">
      <h1>นำเข้าสถานที่ในพื้นที่กิน</h1>
      <p>
        ตรวจรูปหลายเหลี่ยมของพื้นที่กินก่อนนำเข้า ครอบคลุมมหาวิทยาลัยเชียงใหม่
        ประตูใกล้เคียง และนิมมาน
      </p>
      <link
        rel="stylesheet"
        href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      />
      <EatingAreaMap ring={EATING_AREA_RING} />
      <OsmImportForm />
      <p>
        <a href="/form">ไปที่ฟอร์ม</a>
      </p>
    </main>
  );
}
