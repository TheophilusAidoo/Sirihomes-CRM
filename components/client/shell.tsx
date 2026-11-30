"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { ICONS } from "./icons";
import { Bell, ChevronsLeft, LogOut, Menu, Plus, Search, X, UserCircle2, Building2 } from "lucide-react";
import { cn, fmtRelative } from "@/lib/utils";
import type { NavSection } from "@/lib/nav";
import type { Lookups } from "@/lib/lookups";
import { Avatar } from "@/components/ui";
import { AttendanceWidget } from "./attendance-widget";
import { logoutAction } from "@/app/actions/auth";

type Me = { fullName: string; email: string; roleName: string; avatarUrl: string | null; employeeId: string; permissions: string[] };
const Ctx = createContext<{ me: Me; lookups: Lookups } | null>(null);
export const useApp = () => useContext(Ctx)!;
export const useCan = () => { const { me } = useApp(); return (...p: string[]) => p.some((x) => me.permissions.includes(x)); };

export function Shell({ me, nav, lookups, company, attendance, children }: { me: Me; nav: NavSection[]; lookups: Lookups; company: { name: string; product: string; logo_url: string; logo_only?: boolean }; attendance: { checkIn: string | null; checkOut: string | null } | null; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const path = usePathname();
  useEffect(() => { try { setCollapsed(localStorage.getItem("sb-collapsed") === "1"); } catch {} }, []);
  useEffect(() => setMobile(false), [path]);
  const toggle = () => { setCollapsed((c) => { try { localStorage.setItem("sb-collapsed", c ? "0" : "1"); } catch {} return !c; }); };
  const all = nav.flatMap((s) => s.items);
  const activeHref = all.filter((i) => path === i.href || path.startsWith(i.href + "/")).sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const sidebar = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-navy text-slate-300">
      <div className={cn("flex h-16 shrink-0 items-center gap-3 border-b border-white/5 px-4", collapsed && !isMobile && "justify-center px-0")}>
        {company.logo_url && company.logo_only ? (
          <img src={company.logo_url} alt={company.name} className={cn("rounded-xl bg-white object-contain p-1", collapsed && !isMobile ? "h-9 w-9" : "h-10 max-w-[180px] px-2")} />
        ) : (
          <>
            {company.logo_url ? <img src={company.logo_url} alt={company.name} className="h-9 w-9 shrink-0 rounded-xl bg-white object-contain p-1" /> :
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-900/40"><Building2 className="h-5 w-5" /></span>}
            {(!collapsed || isMobile) && <div className="min-w-0 leading-tight"><p className="truncate text-sm font-extrabold tracking-wide text-white">{company.name}</p>{company.product && <p className="truncate text-[11px] font-medium text-brand-300">{company.product}</p>}</div>}
          </>
        )}
        {isMobile && <button onClick={() => setMobile(false)} className="ml-auto rounded-lg p-1.5 hover:bg-white/10"><X className="h-5 w-5" /></button>}
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4 [scrollbar-color:#334155_transparent]">
        {nav.map((s) => (
          <div key={s.title}>
            {(!collapsed || isMobile) ? <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">{s.title}</p> : <div className="mx-auto mb-2 h-px w-6 bg-white/10" />}
            <ul className="space-y-0.5">
              {s.items.map((i) => {
                const Icon = ICONS[i.icon] ?? ICONS.Circle;
                const on = i.href === activeHref;
                return (
                  <li key={i.href}>
                    <Link href={i.href} title={collapsed && !isMobile ? i.label : undefined} className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all",
                      on ? "bg-brand-600 text-white shadow-lg shadow-brand-900/30" : "hover:bg-white/5 hover:text-white", collapsed && !isMobile && "justify-center px-0")}>
                      <Icon className={cn("h-[18px] w-[18px] shrink-0", on ? "text-white" : "text-slate-400 group-hover:text-brand-300")} />
                      {(!collapsed || isMobile) && <span className="truncate">{i.label}</span>}
                    </Link>
                  </li>);
              })}
            </ul>
          </div>
        ))}
      </nav>
      {!isMobile && (
        <button onClick={toggle} className="flex h-12 shrink-0 items-center justify-center gap-2 border-t border-white/5 text-xs font-semibold text-slate-400 transition hover:text-white">
          <ChevronsLeft className={cn("h-4 w-4 transition", collapsed && "rotate-180")} />{!collapsed && "Collapse"}
        </button>
      )}
    </div>
  );

  return (
    <Ctx.Provider value={{ me, lookups }}>
      <div className="min-h-screen">
        <aside className={cn("fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-200 lg:block", collapsed ? "w-[76px]" : "w-[264px]")}>{sidebar(false)}</aside>
        {mobile && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="anim-fade absolute inset-0 bg-navy/50" onClick={() => setMobile(false)} />
            <aside className="anim-slide-left absolute inset-y-0 left-0 w-[280px] max-w-[85vw]">{sidebar(true)}</aside>
          </div>
        )}
        <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-[264px]")}>
          <Topbar me={me} onMenu={() => setMobile(true)} attendance={attendance} />
          <main className="mx-auto max-w-[1600px] px-3 py-4 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-8">{children}</main>
        </div>
        <MobileBottomNav nav={nav} activeHref={activeHref} onMenu={() => setMobile(true)} />
      </div>
    </Ctx.Provider>
  );
}

function MobileBottomNav({ nav, activeHref, onMenu }: { nav: NavSection[]; activeHref?: string; onMenu: () => void }) {
  const all = nav.flatMap((s) => s.items);
  const picks = ["/dashboard", "/leads", "/calls", "/follow-ups"].map((h) => all.find((i) => i.href === h)).filter(Boolean) as { href: string; label: string; icon: string }[];
  const items = picks.length >= 2 ? picks.slice(0, 4) : all.slice(0, 4);
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}>
        {items.map((i) => {
          const Icon = ICONS[i.icon] ?? ICONS.Circle;
          const on = i.href === activeHref;
          const short = i.label.split(" ")[0];
          return (
            <Link key={i.href} href={i.href} className={cn("flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition", on ? "text-brand-600" : "text-slate-500")}>
              <Icon className={cn("h-5 w-5", on && "scale-105")} />
              <span className="max-w-full truncate px-1">{short}</span>
            </Link>
          );
        })}
        <button onClick={onMenu} className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 transition hover:text-brand-600">
          <Menu className="h-5 w-5" />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
}

function Topbar({ me, onMenu, attendance }: { me: Me; onMenu: () => void; attendance: { checkIn: string | null; checkOut: string | null } | null }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const canLeads = ["leads.view_all", "leads.view_team", "leads.view_own"].some((p) => me.permissions.includes(p));
  const doSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) { setSearchOpen(false); router.push(`/leads?q=${encodeURIComponent(q.trim())}`); }
  };
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur-md">
      <div className="flex h-14 items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
        <button onClick={onMenu} className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
        {canLeads && (
          <form onSubmit={doSearch} className="relative hidden max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search leads by name, phone, ID or property…" className="input h-10 border-transparent bg-slate-100/80 pl-9 focus:bg-white" />
          </form>
        )}
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {canLeads && (
            <button onClick={() => setSearchOpen((s) => !s)} className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 md:hidden" aria-label="Search leads">
              {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
            </button>
          )}
          {me.permissions.includes("leads.create") && (
            <Link href="/leads/new" aria-label="Add Lead" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-2.5 text-sm font-semibold text-white shadow-sm shadow-brand-600/25 transition hover:bg-brand-700 sm:h-10 sm:px-3.5">
              <Plus className="h-4 w-4" /><span className="hidden sm:inline">Add Lead</span>
            </Link>
          )}
          <AttendanceWidget initial={attendance} />
          <NotificationBell />
          <div className="relative">
            <button onClick={() => setUserOpen(!userOpen)} className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-slate-100 sm:pr-2" aria-label="Account menu">
              <Avatar name={me.fullName} src={me.avatarUrl} size={32} />
              <div className="hidden text-left leading-tight xl:block"><p className="text-sm font-semibold text-navy">{me.fullName}</p><p className="text-[11px] text-slate-500">{me.roleName}</p></div>
            </button>
            {userOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setUserOpen(false)} />
                <div className="anim-pop absolute right-0 z-20 mt-2 w-60 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-[var(--shadow-pop)]">
                  <div className="px-3 py-2"><p className="truncate text-sm font-semibold">{me.fullName}</p><p className="truncate text-xs text-slate-500">{me.email}</p></div>
                  <div className="my-1 h-px bg-slate-100" />
                  <Link href={`/employees/${me.employeeId}`} onClick={() => setUserOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><UserCircle2 className="h-4 w-4 text-slate-500" />My Profile</Link>
                  <button onClick={() => { setUserOpen(false); logoutAction(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" />Sign out</button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {canLeads && searchOpen && (
        <form onSubmit={doSearch} className="border-t border-slate-100 bg-white px-3 py-2.5 md:hidden">
          <div className="relative flex items-center gap-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Search leads by name, phone, ID…" className="input h-10 border-slate-200 bg-slate-50 pl-9 focus:bg-white" />
            <button type="submit" className="h-10 shrink-0 rounded-xl bg-brand-600 px-3.5 text-sm font-semibold text-white">Go</button>
          </div>
        </form>
      )}
    </header>
  );
}

type Notif = { id: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string; type: string };
function NotificationBell() {
  const [data, setData] = useState<{ unread: number; items: Notif[] }>({ unread: 0, items: [] });
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const load = () => fetch("/api/notifications").then((r) => (r.ok ? r.json() : null)).then((d) => d && setData(d)).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, []);
  const markAll = async () => { await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ all: true }) }); load(); };
  const openItem = async (n: Notif) => {
    setOpen(false);
    if (!n.read_at) await fetch("/api/notifications", { method: "POST", body: JSON.stringify({ id: n.id }) });
    load(); if (n.link) router.push(n.link);
  };
  return (
    <div className="relative">
      <button onClick={() => { setOpen(!open); if (!open) load(); }} className="relative rounded-xl p-2.5 text-slate-600 transition hover:bg-slate-100" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {data.unread > 0 && <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{data.unread > 99 ? "99+" : data.unread}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="anim-pop fixed inset-x-3 top-[4rem] z-20 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[var(--shadow-pop)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[380px]">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <p className="text-sm font-bold">Notifications {data.unread > 0 && <span className="ml-1 rounded-md bg-red-50 px-1.5 py-0.5 text-xs text-red-600">{data.unread} new</span>}</p>
              {data.unread > 0 && <button onClick={markAll} className="text-xs font-semibold text-brand-600 hover:underline">Mark all read</button>}
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {data.items.length === 0 ? <p className="px-4 py-10 text-center text-sm text-slate-400">You&apos;re all caught up</p> : data.items.map((n) => (
                <button key={n.id} onClick={() => openItem(n)} className={cn("flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50", !n.read_at && "bg-brand-50/40")}>
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : n.type.includes("overdue") ? "bg-red-500" : "bg-brand-600")} />
                  <span className="min-w-0"><span className="block text-sm font-semibold text-navy">{n.title}</span>{n.body && <span className="line-clamp-2 block text-xs text-slate-500">{n.body}</span>}<span className="mt-0.5 block text-[11px] text-slate-400">{fmtRelative(n.created_at)}</span></span>
                </button>))}
            </div>
            <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 py-2.5 text-center text-xs font-semibold text-brand-600 hover:bg-slate-50">View all notifications</Link>
          </div>
        </>
      )}
    </div>
  );
}
