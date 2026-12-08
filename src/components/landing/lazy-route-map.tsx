"use client";
import dynamic from "next/dynamic";

/** Leaflet needs the browser, so the landing mockups load the route map client-side only. */
export const RouteMap = dynamic(() => import("@/components/route-map"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#0d2230]" />,
});
