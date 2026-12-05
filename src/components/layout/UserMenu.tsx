"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRightIcon, LogoutIcon, SettingsIcon, UserIcon } from "@/components/ui/Icons";

type Props = {
  fullName: string;
  dniRuc: string;
  initials: string;
  role?: string;
  onLogout: () => void | Promise<void>;
};

const itemClass =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-surface focus:outline-none focus-visible:bg-surface";

export function UserMenu({ fullName, dniRuc, initials, role, onLogout }: Props) {
  const [open, setOpen] = useState(false);
  const maskedDni = dniRuc.length > 4 ? `${"*".repeat(Math.max(0, dniRuc.length - 4))}${dniRuc.slice(-4)}` : dniRuc;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    }
  }, [open]);

  const handleLogout = () => {
    setOpen(false);
    void onLogout();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menú de usuario"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent ring-offset-2 ring-offset-[var(--background)] transition-all hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        {initials}
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Menú de usuario"
          className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] origin-top-right animate-pop overflow-hidden rounded-xl border border-card-border bg-card shadow-xl"
        >
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{fullName}</p>
              <p className="truncate text-xs text-muted">DNI/RUC {maskedDni}</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                {role === "ADMIN" ? "Administrador" : "Contribuyente"}
              </p>
            </div>
          </div>

          <div className="h-px bg-card-border" />

          <div className="p-1.5">
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <UserIcon width={17} height={17} className="text-muted" />
              <span className="flex-1 truncate">Mi Perfil / Datos Personales</span>
              <ChevronRightIcon width={14} height={14} className="text-muted" />
            </Link>
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <SettingsIcon width={17} height={17} className="text-muted" />
              <span className="flex-1 truncate">Configuración</span>
              <ChevronRightIcon width={14} height={14} className="text-muted" />
            </Link>
          </div>

          <div className="h-px bg-card-border" />

          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-soft)] focus:outline-none focus-visible:bg-[var(--danger-soft)]"
            >
              <LogoutIcon width={17} height={17} />
              Cerrar sesión
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
