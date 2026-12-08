import type { NextConfig } from "next";

/**
 * Baseline security headers. No CSP or COOP on purpose: Google sign-in uses a popup that a strict COOP breaks,
 * and a CSP would need allow-listing Firebase, OSRM, Esri tiles, Open-Meteo and Wikipedia.
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The dev-only "N" badge sits on top of the sidebar's sync status; production never shows it anyway.
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
