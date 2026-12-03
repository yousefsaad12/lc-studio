import * as React from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Cpu,
  Plus,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button, Input, Modal } from '@/components/ui/primitives';

const NAV_ITEMS = [
  { to: '/', label: 'Home', exact: true },
  { to: '/topics', label: 'Topics' },
  { to: '/problems', label: 'Problems' },
  { to: '/revisits', label: 'Revisits' },
  { to: '/analytics', label: 'Analytics' },
  { to: '/graph', label: 'Graph' },
  { to: '/ai', label: 'AI Insights' },
  { to: '/settings', label: 'Settings' },
];

export function AppShell() {
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [globalQuery, setGlobalQuery] = React.useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const { data: aiStatus } = useQuery({
    queryKey: ['ai-providers'],
    queryFn: api.getAIProviders,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const geminiHealth = aiStatus?.health?.find((h: any) => h.providerId === 'gemini-cli');

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = globalQuery.trim();
    setSearchOpen(false);
    navigate(q ? `/problems?search=${encodeURIComponent(q)}` : '/problems');
  };

  return (
    <div className="min-h-screen bg-[#060709] text-[#F4F4F5] flex flex-col">
      {/* Top Sticky Navbar (db-studio framed container style) */}
      <header className="sticky top-0 z-40 border-b border-[#1E2028] bg-[#060709]">
        <div className="mx-auto flex h-14 max-w-[1640px] items-center justify-between border-x border-[#1E2028] px-5 sm:px-8">
          {/* Left: Brand */}
          <Link to="/" className="group flex items-center gap-2.5">
            <div className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-[#F4F4F5] text-[#060709] transition-transform duration-150 group-hover:scale-105">
              <Terminal className="h-3.5 w-3.5 stroke-[2.5]" />
            </div>
            <span className="font-mono text-[14px] font-semibold tracking-tight text-[#F4F4F5]">
              lc-studio
            </span>
          </Link>

          {/* Center/Right: Clean Monospace Nav Links */}
          <div className="flex items-center gap-1 sm:gap-2">
            <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Primary navigation">
              {NAV_ITEMS.map((item) => {
                const isActive = item.exact
                  ? location.pathname === item.to
                  : location.pathname.startsWith(item.to);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.exact}
                    className={cn(
                      'relative rounded-[6px] px-3 py-1.5 font-mono text-[12px] transition-colors',
                      isActive
                        ? 'text-[#F4F4F5]'
                        : 'text-[#8B8D98] hover:text-[#E4E4E7]'
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="navbar-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-[6px] border border-[#262832] bg-[#121318]"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="mx-2 hidden h-4 w-[1px] bg-[#22242C] md:block" />

            {/* Search Trigger + AI Status + Add */}
            <div className="hidden items-center gap-2 md:flex">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="flex h-8 items-center gap-2 rounded-lg border border-[#22242C] bg-[#0C0D10] px-2.5 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:border-[#343744] hover:text-[#F4F4F5]"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Search</span>
                <kbd className="rounded-[3px] border border-[#262832] bg-[#14161C] px-1 text-[10px] text-[#A1A1AA]">
                  ⌘K
                </kbd>
              </button>

              <Link
                to="/ai"
                title={geminiHealth?.available ? 'Gemini CLI Ready' : 'Gemini CLI Optional'}
                className="flex h-8 items-center gap-1.5 rounded-[6px] border border-[#22242C] bg-[#0C0D10] px-2.5 font-mono text-[11px] text-[#A1A1AA] transition-colors hover:border-[#343744] hover:text-[#F4F4F5]"
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    geminiHealth?.available ? 'bg-emerald-400' : 'bg-zinc-500'
                  )}
                />
                <Cpu className="h-3.5 w-3.5" />
              </Link>

              <Button size="sm" variant="cta" onClick={() => navigate('/problems?new=1')}>
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Centered Framed Container — lightweight fade-in, no exit wait */}
      <main className="mx-auto flex w-full max-w-[1640px] flex-1 flex-col border-x border-[#1E2028] bg-[#060709]">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.12, ease: 'easeOut' }}
          className="flex flex-1 flex-col"
        >
          <Outlet />
        </motion.div>
      </main>

      {/* Minimal Footer inside framed container */}
      <footer className="border-t border-[#1E2028]">
        <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-2 border-x border-[#1E2028] px-5 py-3.5 font-mono text-[11px] text-[#71717A] sm:px-8">
          <div className="flex items-center gap-2">
            <span className="text-[#A1A1AA]">lc-studio</span>
            <span>·</span>
            <span>Local SQLite · LeetCode (1) + NeetCode 250</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/settings" className="hover:text-[#F4F4F5]">Import / Export</Link>
            <Link to="/ai" className="inline-flex items-center gap-1 hover:text-[#F4F4F5]">
              <Sparkles className="h-3 w-3 text-[#5278E8]" /> Gemini CLI
            </Link>
          </div>
        </div>
      </footer>

      {/* Global Search Command Modal */}
      <Modal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        title="Search Problems & Notes"
        description="Jump straight to filtered problems by title, LeetCode #, topic, or comment text."
        widthClass="max-w-md"
      >
        <form onSubmit={handleGlobalSearch} className="space-y-3">
          <Input
            autoFocus
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="e.g. Sliding Window, 560, Two Sum, rush..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSearchOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="cta">
              Search Tracker
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
