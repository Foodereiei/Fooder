"use client";

import { useState, type FormEvent } from "react";

type ImportResponse =
  | { ok: true; shopCount: number; foodCourtCount: number }
  | { ok: false; message: string };

export function OsmImportForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult("");
    setPending(true);
    try {
      const data = new FormData(event.currentTarget);
      const response = await fetch("/api/osm-import", {
        method: "POST",
        body: data,
      });
      const imported = (await response.json()) as ImportResponse;
      if (!imported.ok) throw new Error(imported.message);
      setResult(
        `นำเข้าแล้ว ร้าน ${imported.shopCount} แห่ง ศูนย์อาหาร ${imported.foodCourtCount} แห่ง`,
      );
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "นำเข้าไม่สำเร็จ กรุณาลองใหม่",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <label>
        รหัสนำเข้า
        <input name="secret" type="password" required autoComplete="off" />
      </label>
      {error ? <p className="error">{error}</p> : null}
      {result ? <p>{result}</p> : null}
      <button type="submit" disabled={pending}>
        {pending ? "กำลังนำเข้า..." : "นำเข้าสถานที่จาก OpenStreetMap"}
      </button>
    </form>
  );
}
