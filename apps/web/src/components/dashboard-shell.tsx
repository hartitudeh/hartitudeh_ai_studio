'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Bot,
  Clapperboard,
  Coins,
  CreditCard,
  Film,
  FolderKanban,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Library,
  LogOut,
  Menu,
  Mic,
  Palette,
  PlusCircle,
  Settings,
  Shield,
  ShoppingBag,
  UserCheck,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import { Badge, Button } from './ui/primitives';

const IS_FREE_MODE = process.env.NEXT_PUBLIC_FREE_MODE !== 'false';

export const DASHBOARD_NAV_ITEMS = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Create Video', href: '/dashboard/create', icon: PlusCircle },
  { label: 'AI Video Director', href: '/dashboard/director', icon: Bot },
  { label: 'Text-to-Video', href: '/dashboard/text-to-video', icon: Video },
  { label: 'Script-to-Video', href: '/dashboard/script-to-video', icon: Layers },
  { label: 'Image-to-Video', href: '/dashboard/image-to-video', icon: Film },
  { label: 'Talking Photo', href: '/dashboard/talking-photo', icon: UserCheck },
  { label: 'AI Avatar Studio', href: '/dashboard/avatars', icon: Clapperboard },
  { label: 'AI Image Studio', href: '/dashboard/images', icon: ImageIcon },
  { label: 'Product Ad Generator', href: '/dashboard/product-ads', icon: ShoppingBag },
  { label: 'AI Voice Studio', href: '/dashboard/voices', icon: Mic },
  { label: 'Video Editor', href: '/dashboard/editor', icon: Wand2 },
  { label: 'Templates', href: '/dashboard/templates', icon: LayoutTemplate },
  { label: 'My Projects', href: '/dashboard/projects', icon: FolderKanban },
  { label: 'Media Library', href: '/dashboard/media', icon: Library },
  { label: 'Brand Kit', href: '/dashboard/brand-kit', icon: Palette },
  ...(IS_FREE_MODE
    ? []
    : [
        { label: 'Credit Wallet', href: '/dashboard/credits', icon: Coins },
        { label: 'Subscription & Billing', href: '/dashboard/billing', icon: CreditCard },
      ]),
  { label: 'Settings', href: '/dashboard/settings', icon: Settings },
  { label: 'Help & Support', href: '/dashboard/support', icon: HelpCircle },
] as const;

interface MeData {
  user: { id: string; email: string; role: string };
  wallet: { balance: number; reserved_balance: number };
  isUnlimited?: boolean;
  subscription: { plan_tier: string };
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [me, setMe] = useState<MeData | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.data) setMe(json.data);
      })
      .catch(() => undefined);

    fetch('/api/v1/notifications')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.data?.notifications) {
          setUnreadCount(json.data.notifications.filter((n: { is_read: boolean }) => !n.is_read).length);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 shadow-sm shadow-indigo-600/20">
            <Film className="h-4 w-4 text-white" />
          </div>
          <span className="text-sm font-bold text-slate-900 tracking-tight">HARTITUDEH</span>
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-slate-500 hover:text-slate-900 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {DASHBOARD_NAV_ITEMS.map((item) => {
          const active =
            item.href === '/dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <item.icon className={`h-4 w-4 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {(me?.user.role === 'admin' || me?.user.role === 'super_admin') && (
          <Link
            href="/admin"
            className="mt-3 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100/70"
          >
            <Shield className="h-4 w-4 shrink-0 text-amber-600" />
            <span>Admin Console</span>
          </Link>
        )}
      </div>

      <div className="border-t border-slate-200 p-3 space-y-2">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Studio Access</span>
            <Badge variant="success" className="uppercase">
              {me?.user?.role === 'admin' || me?.user?.role === 'super_admin' ? 'ADMIN' : 'FREE'}
            </Badge>
          </div>
          <div className="mt-1 text-lg font-bold text-slate-900">
            {me?.isUnlimited || IS_FREE_MODE ? '∞ Unlimited' : (me?.wallet?.balance?.toLocaleString() ?? '—')}
          </div>
        </div>

        <Button variant="ghost" size="sm" className="w-full justify-start text-slate-600" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-64 bg-white border-r border-slate-200 h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/85 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open Navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-slate-700 truncate">
              {me?.user?.email || 'Creative Studio Workspace'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/dashboard/create">
              <Badge variant="success" className="py-1 px-3 cursor-pointer">
                <Coins className="h-3.5 w-3.5" />
                <span>{me?.isUnlimited || IS_FREE_MODE ? 'Free Unlimited Studio' : `${me?.wallet?.balance?.toLocaleString() ?? '—'} credits`}</span>
              </Badge>
            </Link>
            <Link
              href="/dashboard/settings"
              className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-500 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
