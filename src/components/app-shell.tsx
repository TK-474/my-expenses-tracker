'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  List,
  PieChart,
  Plus,
  Repeat,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/auth-context';
import { NewEntryProvider, useNewEntry } from '@/components/new-entry';
import { useSystemThemeSync } from '@/components/theme-toggle';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

// Routes keep their original paths so bookmarks and the installed app still work
const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Summary', icon: Home },
  { href: '/transactions', label: 'Activity', icon: List },
  { href: '/subscriptions', label: 'Recurring', icon: Repeat },
  { href: '/categories', label: 'Budgets', icon: PieChart },
];
const SETTINGS_ITEM: NavItem = { href: '/settings', label: 'Settings', icon: Settings };

export function AppShell({ children }: { children: React.ReactNode }) {
  useSystemThemeSync();
  return (
    <NewEntryProvider>
      <div className="min-h-dvh lg:flex">
        <Sidebar />
        <main className="pt-safe pb-dock mx-auto w-full max-w-[1260px] min-w-0 flex-1 px-4 sm:px-6 lg:px-10 lg:pt-8 lg:pb-12">
          {children}
        </main>
        <Dock />
      </div>
    </NewEntryProvider>
  );
}

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-display font-extrabold tracking-[-0.03em]', className)}>
      Ledger<span className="text-saffron">.</span>
    </span>
  );
}

function Sidebar() {
  const isActive = useIsActive();
  const { user } = useAuth();
  const { openNew } = useNewEntry();
  const initials = (user?.email ?? '?').slice(0, 2).toUpperCase();

  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col gap-6 bg-[#1d1530] px-[18px] py-7 text-white lg:flex dark:border-r dark:border-white/[0.06] dark:bg-[#150f22]">
      <Link href="/dashboard" className="px-2 text-[26px] leading-[30px]">
        <Wordmark />
      </Link>
      <button
        type="button"
        onClick={() => openNew()}
        className="press font-display flex h-12 items-center justify-center gap-2 rounded-2xl bg-saffron text-base font-bold text-[#1d1530] hover:brightness-105"
      >
        <Plus className="size-[18px]" strokeWidth={2.6} />
        New entry
      </button>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {[...NAV_ITEMS, SETTINGS_ITEM].map(item => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-11 items-center gap-3 rounded-[14px] px-3 text-[15px] transition-colors',
                active
                  ? 'bg-white/[0.09] font-semibold text-white'
                  : 'font-medium text-[#b4aacb] hover:bg-white/[0.05] hover:text-white'
              )}
            >
              <Icon className="size-5" strokeWidth={active ? 2 : 1.8} />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <Link
        href="/settings"
        className="mt-auto flex items-center gap-2.5 rounded-2xl bg-white/[0.06] px-3 py-3.5 hover:bg-white/[0.09]"
      >
        <span
          aria-hidden
          className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-[#e4def2] text-[13px] font-semibold text-[#1d1530]"
        >
          {initials}
        </span>
        <span className="truncate text-[13px] text-[#cfc6e8]">{user?.email}</span>
      </Link>
    </aside>
  );
}

function Dock() {
  const isActive = useIsActive();
  const { openNew } = useNewEntry();
  const [first, second, third, fourth] = NAV_ITEMS;

  const tab = (item: NavItem) => {
    const active = isActive(item.href);
    const Icon = item.icon;
    return (
      <Link
        href={item.href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'press flex flex-col items-center gap-1 py-1 text-[11px]',
          active ? 'font-semibold text-white' : 'font-medium text-[#b4aacb]'
        )}
      >
        <Icon className="size-[22px]" strokeWidth={active ? 2.1 : 1.8} />
        {item.label}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Tabs"
      className="bottom-safe fixed inset-x-4 z-40 mx-auto grid h-[68px] max-w-[480px] grid-cols-5 items-center rounded-[26px] bg-dock shadow-[0_14px_30px_rgba(16,10,30,0.35)] lg:hidden dark:shadow-[0_14px_30px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/[0.07]"
    >
      {tab(first)}
      {tab(second)}
      <button
        type="button"
        onClick={() => openNew()}
        aria-label="New entry"
        className="press flex size-[54px] items-center justify-center justify-self-center rounded-[18px] bg-saffron text-[#1d1530]"
      >
        <Plus className="size-[26px]" strokeWidth={2.6} />
      </button>
      {tab(third)}
      {tab(fourth)}
    </nav>
  );
}
