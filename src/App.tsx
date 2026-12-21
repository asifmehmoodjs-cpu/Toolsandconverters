import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { DEFAULT_TOOLS } from './data/defaultTools';
import { auth } from './lib/firebase';
import { checkIsUserAdmin, fetchPublicTools } from './lib/toolsService';
import { AdminPage } from './pages/AdminPage';
import { HomePage } from './pages/HomePage';
import { ToolPage } from './pages/ToolPage';
import type { ToolCategory, ToolItem } from './types/tool';

type ParsedRoute =
  | { view: 'home' }
  | { view: 'tool'; slug: string }
  | { view: 'admin' };

function parseHashRoute(hash: string): ParsedRoute {
  const clean = hash.replace(/^#/, '').split('?')[0] || '/';
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    return { view: 'admin' };
  }
  const toolMatch = clean.match(/^\/tools\/([^/]+)$/);
  if (toolMatch) {
    return { view: 'tool', slug: decodeURIComponent(toolMatch[1]) };
  }
  return { view: 'home' };
}

function AppShell() {
  const [route, setRoute] = useState<ParsedRoute>(() => parseHashRoute(window.location.hash));
  const [activeCategory, setActiveCategory] = useState<ToolCategory | 'All'>('All');
  const [tools, setTools] = useState<ToolItem[]>(DEFAULT_TOOLS);
  const [toolsLoading, setToolsLoading] = useState(true);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await fetchPublicTools();
      setTools(res.tools);
    } catch (err) {
      console.error('Failed to load public catalog from Firestore:', err);
    } finally {
      setToolsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAdminCheckLoading(true);
        const allowed = await checkIsUserAdmin(nextUser);
        setIsAdmin(allowed);
        setAdminCheckLoading(false);
      } else {
        setIsAdmin(false);
        setAdminCheckLoading(false);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateHome = (category?: ToolCategory | 'All') => {
    if (category) setActiveCategory(category);
    window.location.hash = '#/';
    setRoute({ view: 'home' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const navigateTool = (slug: string) => {
    window.location.hash = `#/tools/${encodeURIComponent(slug)}`;
    setRoute({ view: 'tool', slug });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const navigateAdmin = () => {
    window.location.hash = '#/admin';
    setRoute({ view: 'admin' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const activeTool =
    route.view === 'tool' ? tools.find((t) => t.slug === route.slug) : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FB] text-[#111318]">
      <Header
        currentRoute={route.view}
        activeCategory={activeCategory}
        onNavigateHome={navigateHome}
        onNavigateAdmin={navigateAdmin}
      />

      <div className="flex-1">
        {route.view === 'home' && (
          <HomePage
            tools={tools}
            loading={toolsLoading}
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
            onOpenTool={navigateTool}
          />
        )}

        {route.view === 'tool' && (
          <ToolPage
            tool={activeTool}
            allTools={tools}
            loading={toolsLoading}
            onNavigateHome={navigateHome}
            onOpenTool={navigateTool}
          />
        )}

        {route.view === 'admin' && (
          <AdminPage
            user={user}
            authReady={authReady}
            isAdmin={isAdmin}
            adminCheckLoading={adminCheckLoading}
            onCatalogMutated={loadCatalog}
            onOpenTool={navigateTool}
          />
        )}
      </div>

      <footer className="border-t border-[#E4E7EC] bg-white">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6B7280]">
          <span>Filecraft</span>
          <div className="flex items-center gap-5">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                navigateHome('All');
              }}
              className="hover:text-[#111318] transition-colors"
            >
              All Tools
            </a>
            <a
              href="#/admin"
              onClick={(e) => {
                e.preventDefault();
                navigateAdmin();
              }}
              className="hover:text-[#111318] transition-colors"
            >
              Admin
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
