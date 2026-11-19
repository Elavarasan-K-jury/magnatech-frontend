import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["192.168.68.161"],
  turbopack: {
    root: __dirname,
  },
  async rewrites() {
    // Master Controller billing portal (licence.md Milestone N): same-origin
    // proxy so the mc_rt refresh cookie (SameSite=Strict) and credentialed
    // requests work without per-origin CORS on the gateway.
    const target = process.env.MC_PROXY_TARGET || "http://localhost:4000";
    // Licence direct-check (frontend ↔ MC): independent of the gateway so a
    // stripped/disabled guard can't hide a dead licence. Same-origin proxy to
    // MC's public /api/license/* endpoints (no CORS needed on this path).
    // No MC configured (no-MC installs) → rule omitted, the path 404s locally.
    const licenseCheck =
      process.env.NEXT_PUBLIC_LICENSE_CHECK_URL ||
      process.env.LICENSE_CHECK_TARGET ||
      ""
    const rules = [
      {
        source: "/api/v1/mc/:path*",
        destination: `${target}/api/v1/mc/:path*`,
      },
    ];
    if (licenseCheck) {
      rules.push({
        source: "/api/v1/lic/:path*",
        destination: `${licenseCheck}/api/license/:path*`,
      });
    }
    return rules;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;