"use client";

import { useEffect, useRef } from "react";
import type { EatingAreaRing } from "@/lib/domain";

type LeafletMap = {
  fitBounds: (bounds: [number, number][]) => void;
  remove: () => void;
};

type LeafletStatic = {
  map: (element: HTMLElement) => LeafletMap & {
    setView: (center: [number, number], zoom: number) => LeafletMap;
  };
  tileLayer: (
    url: string,
    options: { attribution: string },
  ) => { addTo: (map: LeafletMap) => void };
  polygon: (
    latlngs: [number, number][],
    options: { color: string },
  ) => { addTo: (map: LeafletMap) => void };
};

declare global {
  interface Window {
    L?: LeafletStatic;
  }
}

function loadLeaflet(): Promise<LeafletStatic> {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      "script[data-fooder-leaflet]",
    );
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.L) resolve(window.L);
        else reject(new Error("Leaflet failed to load"));
      });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.dataset.fooderLeaflet = "true";
    script.onload = () => {
      if (window.L) resolve(window.L);
      else reject(new Error("Leaflet failed to load"));
    };
    script.onerror = () => reject(new Error("Leaflet failed to load"));
    document.head.appendChild(script);
  });
}

export function EatingAreaMap({ ring }: { ring: EatingAreaRing }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let map: LeafletMap | undefined;
    let cancelled = false;

    loadLeaflet()
      .then((leaflet) => {
        if (cancelled || !host.current) return;
        const latlngs = ring.map(
          ([lon, lat]) => [lat, lon] as [number, number],
        );
        map = leaflet.map(host.current).setView([18.8009, 98.956], 14);
        leaflet
          .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "© OpenStreetMap",
          })
          .addTo(map);
        leaflet.polygon(latlngs, { color: "#9a3412" }).addTo(map);
        map.fitBounds(latlngs);
      })
      .catch(() => {
        if (host.current) host.current.textContent = "โหลดแผนที่ไม่สำเร็จ";
      });

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [ring]);

  return <div id="eating-area-map" ref={host} />;
}
