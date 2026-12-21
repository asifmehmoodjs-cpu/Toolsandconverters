import type { ToolCategory } from '../types/tool';

interface HeaderProps {
  currentRoute: 'home' | 'tool' | 'admin';
  activeCategory: ToolCategory | 'All';
  onNavigateHome: (category?: ToolCategory | 'All') => void;
  onNavigateAdmin: () => void;
}

const NAV_ITEMS: { label: string; category: ToolCategory | 'All' }[] = [
  { label: 'All Tools', category: 'All' },
  { label: 'PDF', category: 'PDF' },
  { label: 'Images', category: 'Images' },
  { label: 'Documents', category: 'Documents' },
];

export function Header({
  currentRoute,
  activeCategory,
  onNavigateHome,
  onNavigateAdmin,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E4E7EC]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome('All');
          }}
          className="font-display text-xl font-bold tracking-tight text-[#111318] whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
        >
          Filecraft
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5563]"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = currentRoute === 'home' && activeCategory === item.category;
            return (
              <a
                key={item.label}
                href={`#/?category=${encodeURIComponent(item.category)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateHome(item.category);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  isActive
                    ? 'text-[#111318] border-[#1D4ED8]'
                    : 'border-transparent hover:text-[#111318] hover:border-[#D1D5DB]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <a
            href="#/admin"
            onClick={(e) => {
              e.preventDefault();
              onNavigateAdmin();
            }}
            className={`px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              currentRoute === 'admin'
                ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                : 'bg-[#111318] text-white hover:bg-[#272B35]'
            }`}
          >
            Admin
          </a>
        </div>
      </div>
    </header>
  );
}
