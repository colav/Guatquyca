const { withSentryConfig } = require("@sentry/nextjs");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  output: "standalone",
  async redirects() {
    return [
      {
        source: "/app",
        destination: "/",
        permanent: true,
      },
      // The boards 1 to 3 have a name in the URL (F146, D-329); the old routes (and the ones of vri-udea) redirect, with their query. The API does not change.
      ...["vri-udea", "atlas-udea"].flatMap((slug) => [
        ["board-1", "masa-critica"],
        ["board-2", "colaboracion"],
        ["board-3", "capacidades-de-base"],
      ].map(([old, name]) => ({ source: `/observatories/${slug}/${old}/:path*`, destination: `/observatories/atlas-udea/${name}/:path*`, permanent: false }))),
      // The Atlas opens in its first tab, «Agendas y capacidades» (F145, D-328); the old vri-udea goes through it.
      { source: "/observatories/atlas-udea", destination: "/observatories/atlas-udea/agendas", permanent: false },
      // The Atlas UdeA used to live at /observatories/vri-udea: old links keep working.
      {
        source: "/observatories/vri-udea",
        destination: "/observatories/atlas-udea",
        permanent: false,
      },
      {
        source: "/observatories/vri-udea/:path*",
        destination: "/observatories/atlas-udea/:path*",
        permanent: false,
      },
    ];
  },
};

module.exports = withSentryConfig(nextConfig, {
  org: "grupocolav",
  project: "guatquyca-dev",
  sentryUrl: "https://sentry.impactu.colav.co/",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: "/monitoring",
  disableLogger: true,
  automaticVercelMonitors: true,
});
