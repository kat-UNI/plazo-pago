export function getAppUrl(fallbackOrigin?: string | null): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const isLocal = !configured || /localhost|127\.0\.0\.1/.test(configured);

  if (!isLocal) return configured.replace(/\/$/, "");

  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercelHost) {
    return `https://${vercelHost.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  }

  if (fallbackOrigin) return fallbackOrigin.replace(/\/$/, "");

  return (configured || "http://localhost:3000").replace(/\/$/, "");
}
