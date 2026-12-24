"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { useAuth } from "@/lib/context/auth-context";
import { LogOut, Menu, X, ExternalLink } from "lucide-react";

export interface PortalNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface RolePortalShellProps {
  portalTitle: string;
  roleLabel: string;
  accentColor?: string;
  navItems: PortalNavItem[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export function RolePortalShell({
  portalTitle,
  roleLabel,
  navItems,
  activeNav,
  onSelectNav,
  headerRight,
  children,
}: RolePortalShellProps) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-[#f4f2eb] text-stone-900 flex flex-col lg:flex-row font-sans overflow-x-hidden">
      {/* Sidebar Desktop & Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-[#14261b] text-stone-100 flex flex-col justify-between border-r border-stone-800 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="p-5 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="space-y-2.5">
              <div className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#f4f2eb] border border-white/25 shadow-sm">
                <Logo variant="full" height={32} />
              </div>
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#c5922e] text-stone-950 font-mono text-[10px] font-extrabold uppercase tracking-wider">
                  {roleLabel}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup Menu"
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectNav(item.id);
                    setMobileOpen(false);
                  }}
                  className={`w-full min-h-[42px] flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold tracking-wide transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? "bg-[#f4f2eb] text-[#14261b] shadow-sm"
                      : "text-stone-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-left">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        isActive
                          ? "bg-[#1d3a28] text-white"
                          : "bg-[#c5922e] text-stone-950"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-3">
          {user && (
            <div className="flex items-center gap-3">
              <img
                src={user.avatar || "/default-avatar.jpeg"}
                alt={user.name}
                className="w-9 h-9 rounded-lg object-cover border border-white/20 bg-stone-800"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{user.name}</p>
                <p className="text-[10px] font-mono text-stone-300 truncate">{user.email}</p>
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <Link
              href="/"
              className="flex-1 min-h-[40px] py-2 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-stone-100 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Beranda
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 min-h-[40px] py-2 px-2 rounded-lg bg-rose-600/85 hover:bg-rose-600 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-stone-300 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka Menu"
              className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center p-2 rounded-lg border border-stone-300 text-stone-800 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="font-mono text-[10px] text-[#1d3a28] font-bold uppercase tracking-widest">
                {roleLabel} WORKSPACE
              </p>
              <h1 className="text-[clamp(1.15rem,2.2vw,1.5rem)] font-extrabold tracking-tight text-stone-900 truncate">
                {portalTitle}
              </h1>
            </div>
          </div>
          {headerRight && <div className="flex items-center gap-2 shrink-0">{headerRight}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
