import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: [
    "@esflows/types",
    "@esflows/db",
    "@esflows/ai-adapters",
    "@esflows/queue",
  ],
  serverExternalPackages: ["@libsql/client", "libsql"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "replicate.delivery" },
      { protocol: "https", hostname: "pbxt.replicate.delivery" },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  webpack(config: any, { isServer }: { isServer: boolean }) {
    if (isServer && config.externals) {
      // Force @libsql/* native packages out of the webpack bundle.
      // serverExternalPackages alone doesn't propagate through transpilePackages.
      const prev = Array.isArray(config.externals) ? config.externals : [config.externals];
      config.externals = [
        ...prev,
        ({ request }: { request?: string }, callback: (err?: Error | null, result?: string) => void) => {
          if (request && (request.startsWith("@libsql/") || request === "libsql")) {
            return callback(null, `commonjs ${request}`);
          }
          callback();
        },
      ];
    }
    return config;
  },
};

export default config;
