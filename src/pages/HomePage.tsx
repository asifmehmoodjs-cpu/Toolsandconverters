import { useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { ToolIcon } from '../components/ToolIcon';
import { TOOL_CATEGORIES, type ToolCategory, type ToolItem } from '../types/tool';

interface HomePageProps {
  tools: ToolItem[];
  loading: boolean;
  activeCategory: ToolCategory | 'All';
  onCategoryChange: (cat: ToolCategory | 'All') => void;
  onOpenTool: (slug: string) => void;
}

export function HomePage({
  tools,
  loading,
  activeCategory,
  onCategoryChange,
  onOpenTool,
}: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const availableCategories = useMemo(() => {
    const present = new Set<ToolCategory>();
    tools.forEach((t) => present.add(t.category));
    return ['All', ...TOOL_CATEGORIES.filter((c) => present.has(c))] as (ToolCategory | 'All')[];
  }, [tools]);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tools.filter((tool) => {
      if (activeCategory !== 'All' && tool.category !== activeCategory) return false;
      if (!q) return true;
      return (
        tool.title.toLowerCase().includes(q) ||
        tool.shortDescription.toLowerCase().includes(q) ||
        tool.inputFormat.toLowerCase().includes(q) ||
        tool.outputFormat.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q)
      );
    });
  }, [tools, activeCategory, searchQuery]);

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 pb-20 space-y-10">
      <section className="space-y-6">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-[#111318] leading-[1.12]">
            File and format tools, ready to run.
          </h1>
          <p className="text-base text-[#4B5563] leading-relaxed">
            Pick any tool below to open its dedicated workspace. Convert PDF, Word, and image files directly in your browser.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div
            role="tablist"
            aria-label="Filter tools by category"
            className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg overflow-x-auto max-w-full"
          >
            {availableCategories.map((cat) => {
              const selected = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onCategoryChange(cat)}
                  className={`px-3.5 py-1.5 text-sm font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    selected
                      ? 'bg-white text-[#111318] shadow-xs'
                      : 'text-[#5A6270] hover:text-[#111318]'
                  }`}
                >
                  {cat === 'All' ? 'All' : cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search
              className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tools or formats…"
              aria-label="Search tools or formats"
              className="w-full pl-9 pr-8 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg focus:border-[#1D4ED8] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="p-1 text-[#6B7280] hover:text-[#111318] absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Tools grid">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-52 bg-white border border-[#E4E7EC] rounded-xl p-6 animate-pulse flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="w-10 h-10 bg-[#EAECEF] rounded-lg" />
                  <div className="h-5 w-2/3 bg-[#EAECEF] rounded" />
                  <div className="h-4 w-full bg-[#F1F3F6] rounded" />
                </div>
                <div className="h-4 w-1/3 bg-[#F1F3F6] rounded" />
              </div>
            ))}
          </div>
        ) : filteredTools.length === 0 ? (
          <div className="bg-white border border-[#E4E7EC] rounded-xl px-6 py-16 text-center space-y-3">
            <p className="text-base font-semibold text-[#111318]">No matching tools found</p>
            <p className="text-sm text-[#6B7280]">
              Try another keyword or clear your category filter to view the full catalog.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onCategoryChange('All');
              }}
              className="mt-2 inline-flex items-center px-4 py-2 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTools.map((tool) => (
              <a
                key={tool.id}
                href={`#/tools/${tool.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTool(tool.slug);
                }}
                className="group bg-white border border-[#E4E7EC] hover:border-[#1D4ED8]/60 rounded-xl p-6 flex flex-col justify-between min-h-[212px] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              >
                <div>
                  <div className="flex items-start justify-between gap-4 mb-5">
                    <div className="w-10 h-10 rounded-lg bg-[#F1F3F6] text-[#111318] group-hover:bg-[#EFF6FF] group-hover:text-[#1D4ED8] flex items-center justify-center transition-colors shrink-0">
                      <ToolIcon name={tool.icon} className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-mono text-[#6B7280] text-right leading-snug pt-0.5">
                      {tool.inputFormat} → {tool.outputFormat}
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-semibold text-[#111318] group-hover:text-[#1D4ED8] transition-colors mb-2">
                    {tool.title}
                  </h2>
                  <p className="text-sm text-[#4B5563] leading-relaxed line-clamp-2">
                    {tool.shortDescription}
                  </p>
                </div>

                <div className="pt-5 mt-5 border-t border-[#F1F3F6] flex items-center justify-between text-xs text-[#6B7280]">
                  <span>
                    {tool.category} · {tool.engine === 'external-link' ? 'External' : 'Browser-local'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#111318] group-hover:text-[#1D4ED8] transition-colors">
                    Open
                    <ArrowRight
                      className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
