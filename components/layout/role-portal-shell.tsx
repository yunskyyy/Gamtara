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
    <div className="min-h-screen bg-[#f4f2eb] text-stone-900 flex flex-col lg:flex-row font-sans">
      {/* Sidebar Desktop & Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-[#14261b] text-stone-100 flex flex-col justify-between border-r border-stone-800 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="p-5 border-b border-white/10 flex items-center justify-between">
            <div>
              <Logo variant="full" height={34} />
              <span className="mt-2 inline-block px-2 py-0.5 bg-[#c5922e] text-stone-950 font-mono text-[10px] font-extrabold uppercase tracking-wider">
                {roleLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 text-stone-300 hover:text-white cursor-pointer"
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
                  className={`w-full min-h-[42px] flex items-center justify-between px-3.5 py-2.5 text-xs font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#f4f2eb] text-[#14261b]"
                      : "text-stone-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[10px] font-extrabold ${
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
                className="w-9 h-9 object-cover border border-white/20 bg-stone-800"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{user.name}</p>
                <p className="text-[10px] font-mono text-stone-400 truncate">{user.email}</p>
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <Link
              href="/"
              className="flex-1 min-h-[40px] py-2 px-2 bg-white/10 hover:bg-white/15 text-stone-200 text-[10px] font-mono font-bold uppercase flex items-center justify-center gap-1"
            >
              <ExternalLink className="w-3 h-3" /> Beranda
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 min-h-[40px] py-2 px-2 bg-rose-600/80 hover:bg-rose-600 text-white text-[10px] font-mono font-bold uppercase flex items-center justify-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3 h-3" /> Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-stone-300 px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka Menu"
              className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center p-2 border border-stone-300 text-stone-800 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <p className="font-mono text-[10px] text-[#1d3a28] font-bold uppercase tracking-widest">
                {roleLabel} WORKSPACE
              </p>
              <h1 className="text-[clamp(1.15rem,2.2vw,1.5rem)] font-extrabold tracking-tight text-stone-900">
                {portalTitle}
              </h1>
            </div>
          </div>
          {headerRight && <div className="flex items-center gap-2">{headerRight}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
