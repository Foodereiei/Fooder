"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { submitBatch } from "@/app/actions";
import { compressPhoto } from "@/lib/compress-photo";
import {
  FORM_MORE_COPY,
  FORM_WAITING_COPY,
  type SearchableFoodCourt,
  type SearchableShop,
  type ShopKind,
} from "@/lib/domain";
import {
  foodCourtMatchesQuery,
  parseSearchableFoodCourts,
  parseSearchableShops,
  shopMatchesQuery,
} from "@/lib/osm";
import { uploadPhoto } from "@/lib/upload-photo";

type DishFields = {
  dishName: string;
  price: string;
  photo: File | null;
};

const EMPTY_DISH: DishFields = { dishName: "", price: "", photo: null };

function coordsLabel(place: { latitude: number; longitude: number }): string {
  return `${place.latitude.toFixed(5)}, ${place.longitude.toFixed(5)}`;
}

export function ContributorForm() {
  const [shopKind, setShopKind] = useState<ShopKind>("storefront");
  const [stall, setStall] = useState(false);
  const [shopName, setShopName] = useState("");
  const [mapOrCoords, setMapOrCoords] = useState("");
  const [openingHours, setOpeningHours] = useState("");
  const [existingShopId, setExistingShopId] = useState("");
  const [hoursLocked, setHoursLocked] = useState(false);
  const [foodCourtName, setFoodCourtName] = useState("");
  const [foodCourtMapOrCoords, setFoodCourtMapOrCoords] = useState("");
  const [existingFoodCourtId, setExistingFoodCourtId] = useState("");
  const [catalog, setCatalog] = useState<SearchableShop[]>([]);
  const [foodCourtCatalog, setFoodCourtCatalog] = useState<SearchableFoodCourt[]>(
    [],
  );
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [foodCourtSuggestOpen, setFoodCourtSuggestOpen] = useState(false);
  const [dishes, setDishes] = useState<DishFields[]>([{ ...EMPTY_DISH }]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return;
    const endpoint = new URL("/rest/v1/shops", url);
    endpoint.searchParams.set("searchable", "eq.true");
    endpoint.searchParams.set(
      "select",
      "id,name,name_th,name_en,latitude,longitude,opening_hours,osm_id",
    );
    fetch(endpoint, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
    })
      .then(async (response) => {
        if (!response.ok) return;
        const body: unknown = await response.json();
        setCatalog(parseSearchableShops(body));
      })
      .catch(() => {
        setCatalog([]);
      });
    const courtsEndpoint = new URL("/rest/v1/food_courts", url);
    courtsEndpoint.searchParams.set(
      "select",
      "id,name,latitude,longitude,osm_id",
    );
    fetch(courtsEndpoint, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
    })
      .then(async (response) => {
        if (!response.ok) return;
        const body: unknown = await response.json();
        setFoodCourtCatalog(parseSearchableFoodCourts(body));
      })
      .catch(() => {
        setFoodCourtCatalog([]);
      });
  }, []);

  const suggestions = useMemo(() => {
    if (shopKind !== "storefront" || stall) return [];
    return catalog
      .filter((shop) => shopMatchesQuery(shop, shopName))
      .slice(0, 8);
  }, [catalog, shopKind, stall, shopName]);

  const foodCourtSuggestions = useMemo(() => {
    if (shopKind !== "storefront" || !stall) return [];
    return foodCourtCatalog
      .filter((foodCourt) => foodCourtMatchesQuery(foodCourt, foodCourtName))
      .slice(0, 8);
  }, [foodCourtCatalog, shopKind, stall, foodCourtName]);

  function updateDish(index: number, patch: Partial<DishFields>) {
    setDishes((current) =>
      current.map((dish, dishIndex) =>
        dishIndex === index ? { ...dish, ...patch } : dish,
      ),
    );
  }

  function chooseShop(shop: SearchableShop) {
    setExistingShopId(shop.id);
    setShopName(shop.name);
    setMapOrCoords(`${shop.latitude},${shop.longitude}`);
    setOpeningHours(shop.openingHours ?? "");
    setHoursLocked(Boolean(shop.openingHours));
    setSuggestOpen(false);
  }

  function chooseFoodCourt(foodCourt: SearchableFoodCourt) {
    setExistingFoodCourtId(foodCourt.id);
    setFoodCourtName(foodCourt.name);
    setFoodCourtMapOrCoords(`${foodCourt.latitude},${foodCourt.longitude}`);
    setFoodCourtSuggestOpen(false);
  }

  function resetForm() {
    setDone(false);
    setError("");
    setShopKind("storefront");
    setStall(false);
    setShopName("");
    setMapOrCoords("");
    setOpeningHours("");
    setExistingShopId("");
    setHoursLocked(false);
    setFoodCourtName("");
    setFoodCourtMapOrCoords("");
    setExistingFoodCourtId("");
    setDishes([{ ...EMPTY_DISH }]);
    setFormKey((key) => key + 1);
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
      payload.set("shopName", shopName);
      payload.set("mapOrCoords", mapOrCoords);
      payload.set("openingHours", openingHours);
      if (existingShopId && shopKind === "storefront" && !stall) {
        payload.set("shopId", existingShopId);
      }
      if (existingFoodCourtId && shopKind === "storefront" && stall) {
        payload.set("foodCourtId", existingFoodCourtId);
      }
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
        <button type="button" onClick={resetForm}>
          {FORM_MORE_COPY}
        </button>
      </div>
    );
  }

  return (
    <form key={formKey} onSubmit={onSubmit}>
      <label>
        ชื่อร้าน
        <input
          name="shopName"
          required
          autoComplete="off"
          value={shopName}
          onChange={(event) => {
            setShopName(event.target.value);
            setExistingShopId("");
            setHoursLocked(false);
            setSuggestOpen(true);
          }}
          onFocus={() => setSuggestOpen(true)}
        />
      </label>

      {suggestOpen && suggestions.length > 0 ? (
        <ul className="suggest">
          {suggestions.map((shop) => (
            <li key={shop.id}>
              <button type="button" onClick={() => chooseShop(shop)}>
                {shop.name} ({coordsLabel(shop)})
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <label>
        ประเภทร้าน
        <select
          name="shopKind"
          value={shopKind}
          onChange={(event) => {
            const next = event.target.value as ShopKind;
            setShopKind(next);
            if (next !== "storefront") {
              setStall(false);
              setExistingShopId("");
              setHoursLocked(false);
            }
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
            onChange={(event) => {
              setStall(event.target.checked);
              if (event.target.checked) {
                setExistingShopId("");
                setHoursLocked(false);
              }
            }}
          />
          ร้านนี้อยู่ในศูนย์อาหาร
        </label>
      ) : null}

      {shopKind === "storefront" && !stall ? (
        <>
          <label>
            ลิงก์แผนที่หรือพิกัด
            <input
              name="mapOrCoords"
              required
              autoComplete="off"
              readOnly={Boolean(existingShopId)}
              value={mapOrCoords}
              onChange={(event) => setMapOrCoords(event.target.value)}
            />
          </label>
          <label>
            เวลาเปิด
            <input
              name="openingHours"
              required
              autoComplete="off"
              readOnly={hoursLocked}
              value={openingHours}
              onChange={(event) => setOpeningHours(event.target.value)}
            />
          </label>
        </>
      ) : null}

      {shopKind === "storefront" && stall ? (
        <>
          <label>
            ชื่อศูนย์อาหาร
            <input
              name="foodCourtName"
              required
              autoComplete="off"
              value={foodCourtName}
              onChange={(event) => {
                setFoodCourtName(event.target.value);
                setExistingFoodCourtId("");
                setFoodCourtSuggestOpen(true);
              }}
              onFocus={() => setFoodCourtSuggestOpen(true)}
            />
          </label>
          {foodCourtSuggestOpen && foodCourtSuggestions.length > 0 ? (
            <ul className="suggest">
              {foodCourtSuggestions.map((foodCourt) => (
                <li key={foodCourt.id}>
                  <button
                    type="button"
                    onClick={() => chooseFoodCourt(foodCourt)}
                  >
                    {foodCourt.name} ({coordsLabel(foodCourt)})
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <label>
            ลิงก์แผนที่หรือพิกัดของศูนย์อาหาร
            <input
              name="foodCourtMapOrCoords"
              required
              autoComplete="off"
              readOnly={Boolean(existingFoodCourtId)}
              value={foodCourtMapOrCoords}
              onChange={(event) => setFoodCourtMapOrCoords(event.target.value)}
            />
          </label>
          <label>
            จุดสังเกตร้าน
            <input name="stallLandmark" required autoComplete="off" />
          </label>
          <label>
            เวลาเปิด
            <input
              name="openingHours"
              required
              autoComplete="off"
              value={openingHours}
              onChange={(event) => setOpeningHours(event.target.value)}
            />
          </label>
        </>
      ) : null}

      {shopKind === "cart" ? (
        <>
          <label>
            ลิงก์แผนที่หรือพิกัด
            <input
              name="mapOrCoords"
              required
              autoComplete="off"
              value={mapOrCoords}
              onChange={(event) => setMapOrCoords(event.target.value)}
            />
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
