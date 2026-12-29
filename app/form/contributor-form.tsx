"use client";

import { useState, type FormEvent } from "react";
import { submitBatch } from "@/app/actions";
import { compressPhoto } from "@/lib/compress-photo";
import {
  FORM_MORE_COPY,
  FORM_WAITING_COPY,
  type ShopKind,
} from "@/lib/domain";
import { uploadPhoto } from "@/lib/upload-photo";

type DishFields = {
  dishName: string;
  price: string;
  photo: File | null;
};

const EMPTY_DISH: DishFields = { dishName: "", price: "", photo: null };

export function ContributorForm() {
  const [shopKind, setShopKind] = useState<ShopKind>("storefront");
  const [stall, setStall] = useState(false);
  const [dishes, setDishes] = useState<DishFields[]>([{ ...EMPTY_DISH }]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [formKey, setFormKey] = useState(0);

  function updateDish(index: number, patch: Partial<DishFields>) {
    setDishes((current) =>
      current.map((dish, dishIndex) =>
        dishIndex === index ? { ...dish, ...patch } : dish,
      ),
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = event.currentTarget;
    const data = new FormData(form);

    try {
      const photoPaths: string[] = [];
      const compressed: Blob[] = [];
      for (let index = 0; index < dishes.length; index += 1) {
        const file = dishes[index]?.photo;
        if (!file) throw new Error("กรุณาเลือกรูปเมนู");
        compressed.push(await compressPhoto(file));
      }
      for (const blob of compressed) {
        const path = `${crypto.randomUUID()}.jpg`;
        await uploadPhoto(path, blob);
        photoPaths.push(path);
      }

      const payload = new FormData();
      for (const [key, value] of data.entries()) {
        if (typeof value === "string") payload.set(key, value);
      }
      payload.set("shopKind", shopKind);
      payload.set("stall", stall ? "yes" : "no");
      payload.set("dishCount", String(dishes.length));
      dishes.forEach((dish, index) => {
        payload.set(`dishName-${index}`, dish.dishName);
        payload.set(`price-${index}`, dish.price);
        payload.set(`photoPath-${index}`, photoPaths[index] ?? "");
      });

      const result = await submitBatch(payload);
      if (!result.ok) throw new Error(result.message);
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ส่งไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div>
        <p>{FORM_WAITING_COPY}</p>
        <button
          type="button"
          onClick={() => {
            setDone(false);
            setError("");
            setShopKind("storefront");
            setStall(false);
            setDishes([{ ...EMPTY_DISH }]);
            setFormKey((key) => key + 1);
          }}
        >
          {FORM_MORE_COPY}
        </button>
      </div>
    );
  }

  return (
    <form key={formKey} onSubmit={onSubmit}>
      <label>
        ชื่อร้าน
        <input name="shopName" required autoComplete="off" />
      </label>

      <label>
        ประเภทร้าน
        <select
          name="shopKind"
          value={shopKind}
          onChange={(event) => {
            const next = event.target.value as ShopKind;
            setShopKind(next);
            if (next !== "storefront") setStall(false);
          }}
        >
          <option value="storefront">หน้าร้าน</option>
          <option value="cart">รถเข็น</option>
          <option value="delivery_only">สั่งอย่างเดียว</option>
        </select>
      </label>

      {shopKind === "storefront" ? (
        <label className="check">
          <input
            type="checkbox"
            checked={stall}
            onChange={(event) => setStall(event.target.checked)}
          />
          ร้านนี้อยู่ในศูนย์อาหาร
        </label>
      ) : null}

      {shopKind === "storefront" && !stall ? (
        <>
          <label>
            ลิงก์แผนที่หรือพิกัด
            <input name="mapOrCoords" required autoComplete="off" />
          </label>
          <label>
            เวลาเปิด
            <input name="openingHours" required autoComplete="off" />
          </label>
        </>
      ) : null}

      {shopKind === "storefront" && stall ? (
        <>
          <label>
            ชื่อศูนย์อาหาร
            <input name="foodCourtName" required autoComplete="off" />
          </label>
          <label>
            ลิงก์แผนที่หรือพิกัดของศูนย์อาหาร
            <input name="foodCourtMapOrCoords" required autoComplete="off" />
          </label>
          <label>
            จุดสังเกตร้าน
            <input name="stallLandmark" required autoComplete="off" />
          </label>
          <label>
            เวลาเปิด
            <input name="openingHours" required autoComplete="off" />
          </label>
        </>
      ) : null}

      {shopKind === "cart" ? (
        <>
          <label>
            ลิงก์แผนที่หรือพิกัด
            <input name="mapOrCoords" required autoComplete="off" />
          </label>
          <label>
            จุดสังเกต
            <input name="landmark" required autoComplete="off" />
          </label>
        </>
      ) : null}

      {shopKind === "delivery_only" ? (
        <label>
          ลิงก์สั่งอาหาร
          <input name="orderLink" type="url" required autoComplete="off" />
        </label>
      ) : null}

      {dishes.map((dish, index) => (
        <fieldset key={index}>
          <legend>เมนูที่ {index + 1}</legend>
          <label>
            ชื่อเมนู
            <input
              required
              autoComplete="off"
              value={dish.dishName}
              onChange={(event) =>
                updateDish(index, { dishName: event.target.value })
              }
            />
          </label>
          <label>
            รูปเมนู
            <input
              type="file"
              accept="image/*"
              required
              onChange={(event) =>
                updateDish(index, { photo: event.target.files?.[0] ?? null })
              }
            />
          </label>
          <label>
            ราคา (ไม่บังคับ)
            <input
              inputMode="decimal"
              autoComplete="off"
              value={dish.price}
              onChange={(event) =>
                updateDish(index, { price: event.target.value })
              }
            />
          </label>
        </fieldset>
      ))}

      <button
        type="button"
        onClick={() => setDishes((current) => [...current, { ...EMPTY_DISH }])}
      >
        เพิ่มเมนู
      </button>

      {error ? <p className="error">{error}</p> : null}

      <button type="submit" disabled={pending}>
        {pending ? "กำลังส่ง..." : "ส่ง"}
      </button>
    </form>
  );
}
