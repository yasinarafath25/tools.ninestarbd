import type { NextConfig } from "next";
import createNextIntl from "next-intl/plugin";

const config: NextConfig = {
  poweredByHeader: false, reactStrictMode: true, outputFileTracingRoot: import.meta.dirname,
  serverExternalPackages: ["pg"],
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "no-referrer" }, { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ...(process.env.APP_ENV && process.env.APP_ENV !== "local" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
    ] }];
  },
};
export default createNextIntl("./src/i18n/request.ts")(config);
