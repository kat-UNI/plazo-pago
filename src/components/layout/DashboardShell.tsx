"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";


import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { UserMenu } from "@/components/layout/UserMenu";
import {
  BellIcon,
  CalendarIcon,
  CardIcon,
  ReceiptIcon,
  ScanIcon,
  SettingsIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/ui/Icons";

type User = { id: string; fullName: string; dniRuc: string; role: string };

const citizenNavItems = [
  { href: "/debts", label: "Mis deudas", short: "Deudas", Icon: ReceiptIcon },
  { href: "/installments", label: "Fraccionamientos", short: "Cuotas", Icon: CalendarIcon },
  { href: "/payments", label: "Historial", short: "Historial", Icon: CardIcon },
  { href: "/notificaciones", label: "Notificaciones", short: "Avisos", Icon: BellIcon },
  { href: "/profile", label: "Perfil", short: "Perfil", Icon: UserIcon },
];

const adminNavItems = [
  { href: "/admin", label: "Panel", short: "Panel", Icon: SettingsIcon },
  { href: "/audit", label: "Auditoría", short: "Auditoría", Icon: ShieldIcon },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
        else router.push("/login");
      })
      .finally(() => setLoading(false));
  }, [router]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        fetch("/api/auth/logout", { method: "POST" }).finally(() => router.push("/login"));
      }, 15 * 60 * 1000);
    };
    const events = ["mousemove", "keydown", "click", "touchstart"];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [router]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const isAdmin = user?.role === "ADMIN";
  const items = isAdmin ? adminNavItems : citizenNavItems;
  const mobileItems = items.slice(0, 5);
  const initials = user?.fullName?.trim()?.split(/\s+/).map((p) => p.charAt(0).toUpperCase()).slice(0, 2).join("") || "?";
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-card-border border-t-accent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 w-full bg-slate-900 text-white shadow-sm">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold tracking-tight">
              <span className="text-white">Plazo</span>
              <span className="text-blue-400">Pago</span>
            </span>
          </div>

          <nav className="hidden items-center gap-6 md:flex">
            {items.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-sm font-medium transition-colors ${
                    active ? "text-white underline underline-offset-8" : "text-slate-300 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            {isAdmin && (
              <span className="hidden items-center rounded-md bg-blue-600 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-white sm:inline-flex">
                Admin
              </span>
            )}
            <ThemeToggle className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-transparent text-white transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40" />
            <div className="flex items-center gap-3">
              <UserMenu
                fullName={user?.fullName ?? ""}
                dniRuc={user?.dniRuc ?? ""}
                initials={initials}
                role={user?.role}
                onLogout={logout}
              />
              <span className="hidden max-w-[14rem] truncate text-sm text-white sm:inline lg:max-w-none">
                {user?.fullName} · DNI {user?.dniRuc ? `${user.dniRuc.slice(0, 2)}****${user.dniRuc.slice(-2)}` : ""}
              </span>
            </div>
            <button
              onClick={logout}
              className="hidden text-sm font-medium text-slate-300 hover:text-white md:inline-flex"
            >
              Salir
            </button>
          </div>
        </div>
      </header>

      <div>
        <main className="mx-auto w-full max-w-7xl animate-fade-in px-4 pb-[calc(9rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 md:pb-10 md:pt-7 lg:px-10">
          {children}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-card-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="mx-auto flex h-16 max-w-md items-stretch justify-around px-2">
          {mobileItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-accent" />}
                <item.Icon width={19} height={19} />
                {item.short}
              </Link>
            );
          })}
        </div>
      </nav>

      <Link
        href="/debts"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_10px_24px_-8px_var(--accent)] transition-transform active:scale-95 md:hidden"
        aria-label="Pagar una deuda"
      >
        <ScanIcon width={22} height={22} />
      </Link>
    </div>
  );
}
