import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stamped into every build so open tabs can tell when a new deploy is live
  env: {
    NEXT_PUBLIC_BUILD_ID:
      process.env.VERCEL_GIT_COMMIT_SHA ??
      (process.env.NODE_ENV === "production" ? String(Date.now()) : "dev"),
  },
  async redirects() {
    return [
      // The Expenses ledger became the Transactions ledger (income + expenses)
      { source: "/expenses", destination: "/transactions", permanent: true },
    ];
  },
};

export default nextConfig;
