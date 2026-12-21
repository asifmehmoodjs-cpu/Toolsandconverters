import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ToolIcon } from '../components/ToolIcon';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../lib/firebase';
import {
  addAdminMember,
  createTool,
  deleteTool,
  fetchAdmins,
  fetchAdminTools,
  initializeCatalogWithDefaults,
  removeAdminMember,
  toggleToolPublished,
  updateTool,
} from '../lib/toolsService';
import {
  slugify,
  TOOL_CATEGORIES,
  TOOL_ENGINES,
  TOOL_ICONS,
  TOOL_LIMITS,
  validateToolInput,
  type AdminMember,
  type ToolCategory,
  type ToolEngine,
  type ToolFormInput,
  type ToolIconName,
  type ToolItem,
} from '../types/tool';

interface AdminPageProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminCheckLoading: boolean;
  onCatalogMutated: () => Promise<void>;
  onOpenTool: (slug: string) => void;
}

function emptyForm(nextOrder: number): ToolFormInput {
  return {
    title: '',
    slug: '',
    category: 'Utilities',
    shortDescription: '',
    longDescription: '',
    inputFormat: 'PNG / JPG',
    outputFormat: 'WebP',
    icon: 'Wrench',
    engine: 'image-converter',
    targetFormat: 'image/webp',
    defaultQuality: 85,
    externalUrl: '',
    published: true,
    featured: false,
    order: nextOrder,
  };
}

export function AdminPage({
  user,
  authReady,
  isAdmin,
  adminCheckLoading,
  onCatalogMutated,
  onOpenTool,
}: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<'tools' | 'admins'>('tools');
  const [tools, setTools] = useState<ToolItem[]>([]);
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<ToolCategory | 'All'>('All');
  const [bannerMsg, setBannerMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState<ToolFormInput>(() => emptyForm(10));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin invite state
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminNote, setNewAdminNote] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);

  const loadData = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    try {
      const [toolRes, adminList] = await Promise.all([fetchAdminTools(), fetchAdmins()]);
      setTools(toolRes.tools);
      setInitialized(toolRes.initialized);
      setAdmins(adminList);
    } catch (err) {
      setBannerMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to load admin records.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void loadData();
    }
  }, [authReady, user, isAdmin, loadData]);

  const handleSignIn = async () => {
    setBannerMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setBannerMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.',
      });
    }
  };

  const handleInitialize = async () => {
    if (!user) return;
    setSaving(true);
    setBannerMsg(null);
    try {
      await initializeCatalogWithDefaults(user.uid);
      await loadData();
      await onCatalogMutated();
      setBannerMsg({
        kind: 'success',
        text: 'Catalog initialized with the 8 starter file converter tools.',
      });
    } catch (err) {
      setBannerMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to initialize catalog.',
      });
    } finally {
      setSaving(false);
    }
  };

  const openCreateModal = () => {
    const maxOrder = tools.reduce((m, t) => Math.max(m, t.order), 0);
    setEditingId(null);
    setSlugTouched(false);
    setForm(emptyForm(maxOrder + 1));
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (tool: ToolItem) => {
    setEditingId(tool.id);
    setSlugTouched(true);
    setForm({
      title: tool.title,
      slug: tool.slug,
      category: tool.category,
      shortDescription: tool.shortDescription,
      longDescription: tool.longDescription,
      inputFormat: tool.inputFormat,
      outputFormat: tool.outputFormat,
      icon: tool.icon,
      engine: tool.engine,
      targetFormat: tool.targetFormat,
      defaultQuality: tool.defaultQuality,
      externalUrl: tool.externalUrl,
      published: tool.published,
      featured: tool.featured,
      order: tool.order,
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSaveTool = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const err = validateToolInput(form);
    if (err) {
      setFormError(err);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await updateTool(editingId, form);
        setBannerMsg({ kind: 'success', text: `Updated "${form.title.trim()}".` });
      } else {
        await createTool(form, user.uid);
        setBannerMsg({ kind: 'success', text: `Added "${form.title.trim()}" to the tools grid.` });
      }
      setEditorOpen(false);
      await loadData();
      await onCatalogMutated();
    } catch (saveErr) {
      setFormError(saveErr instanceof Error ? saveErr.message : 'Unable to save tool.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (tool: ToolItem) => {
    try {
      await toggleToolPublished(tool.id, !tool.published);
      await loadData();
      await onCatalogMutated();
    } catch (err) {
      setBannerMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to update visibility.',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTool(id);
      setConfirmDeleteId(null);
      await loadData();
      await onCatalogMutated();
      setBannerMsg({ kind: 'success', text: 'Tool removed from catalog.' });
    } catch (err) {
      setBannerMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete tool.',
      });
    }
  };

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
    setSavingAdmin(true);
    setBannerMsg(null);
    try {
      await addAdminMember(newAdminUid, newAdminEmail, newAdminNote, user.uid);
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminNote('');
      await loadData();
      setBannerMsg({ kind: 'success', text: 'Admin member added.' });
    } catch (err) {
      setBannerMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to add admin member.',
      });
    } finally {
      setSavingAdmin(false);
    }
  };

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tools.filter((t) => {
      if (catFilter !== 'All' && t.category !== catFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.engine.toLowerCase().includes(q)
      );
    });
  }, [tools, search, catFilter]);

  const publishedCount = tools.filter((t) => t.published).length;
  const draftCount = tools.length - publishedCount;
  const categoryCount = new Set(tools.map((t) => t.category)).size;

  if (!authReady || adminCheckLoading) {
    return (
      <main className="max-w-5xl mx-auto px-5 sm:px-8 py-24 flex items-center justify-center gap-2 text-sm text-[#4B5563]">
        <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
        Verifying admin session…
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-md mx-auto px-5 sm:px-8 py-24">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 text-center space-y-5">
          <div className="w-11 h-11 mx-auto rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-[#111318]">Admin sign in</h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Sign in with your verified Google account to add, edit, reorder, or publish tools on the Filecraft grid.
            </p>
          </div>
          {bannerMsg && (
            <p role="alert" className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg p-3">
              {bannerMsg.text}
            </p>
          )}
          <button
            type="button"
            onClick={handleSignIn}
            className="w-full px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
          >
            Continue with Google
          </button>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-5 sm:px-8 py-24">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#111318]">Access restricted</h1>
          <p className="text-sm text-[#4B5563] leading-relaxed">
            Your account ({user.email}) does not currently have admin permission to manage the Filecraft catalog. Share your User ID below with an existing administrator to request access.
          </p>
          <div className="bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg p-3 text-xs font-mono text-[#1F2937] break-all">
            UID: {user.uid}
          </div>
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-20 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#111318]">
            Catalog Admin
          </h1>
          <p className="text-sm text-[#4B5563]">
            Signed in as {user.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#4B5563] bg-white border border-[#E4E7EC] hover:text-[#111318] rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Tool
          </button>
        </div>
      </div>

      {/* Real counts KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#6B7280]">Published Tools</p>
          <p className="font-mono tabular-nums text-2xl font-medium text-[#111318] mt-1">{publishedCount}</p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#6B7280]">Draft / Hidden</p>
          <p className="font-mono tabular-nums text-2xl font-medium text-[#111318] mt-1">{draftCount}</p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#6B7280]">Active Categories</p>
          <p className="font-mono tabular-nums text-2xl font-medium text-[#111318] mt-1">{categoryCount}</p>
        </div>
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-5">
          <p className="text-xs text-[#6B7280]">Catalog Source</p>
          <p className="text-sm font-semibold text-[#111318] mt-2">
            {initialized ? 'Database managed' : 'Built-in defaults'}
          </p>
        </div>
      </section>

      {bannerMsg && (
        <div
          role={bannerMsg.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 px-4 py-3 text-sm rounded-lg border ${
            bannerMsg.kind === 'error'
              ? 'bg-red-50 border-red-200 text-[#B91C1C]'
              : 'bg-emerald-50 border-emerald-200 text-[#047857]'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setBannerMsg(null)}
            className="p-1 opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!initialized && (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base font-semibold text-[#111318] inline-flex items-center gap-2">
              <Database className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              Initialize catalog in database
            </h2>
            <p className="text-sm text-[#4B5563]">
              Import the 8 starter PDF, Word, and image converter tools into your Firestore database so you can edit, hide, reorder, or delete any of them right from this table.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleInitialize}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#111318] hover:bg-[#272B35] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            Seed 8 Starter Tools
          </button>
        </div>
      )}

      <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('tools')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            activeTab === 'tools' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#5A6270]'
          }`}
        >
          Tools ({tools.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('admins')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            activeTab === 'admins' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#5A6270]'
          }`}
        >
          Admin Team ({admins.length + 1})
        </button>
      </div>

      {activeTab === 'tools' ? (
        <section className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#E4E7EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter catalog…"
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg focus:bg-white"
              />
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as ToolCategory | 'All')}
              className="px-3 py-1.5 text-sm bg-white border border-[#E4E7EC] rounded-lg w-full sm:w-44"
            >
              <option value="All">All categories</option>
              {TOOL_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-[#6B7280]">Loading tools…</div>
          ) : filteredTools.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm font-medium text-[#111318]">No tools stored in database yet</p>
              <p className="text-xs text-[#6B7280]">
                Click “Add Tool” to create a new converter page, or “Seed 8 Starter Tools” above to manage the defaults.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F8F9FB] text-xs font-medium text-[#6B7280]">
                    <th className="py-3 px-4">Order</th>
                    <th className="py-3 px-4">Tool</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Engine</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] text-sm">
                  {filteredTools.map((tool) => (
                    <tr key={tool.id} className="hover:bg-[#F8F9FB] transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#6B7280]">
                        {tool.order}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-md bg-[#F1F3F6] text-[#111318] flex items-center justify-center shrink-0">
                            <ToolIcon name={tool.icon} className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-[#111318] truncate">{tool.title}</p>
                            <p className="text-xs font-mono text-[#6B7280] truncate">
                              /tools/{tool.slug}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#4B5563] whitespace-nowrap">{tool.category}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#4B5563] whitespace-nowrap">
                        {tool.engine}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            tool.published ? 'text-[#047857]' : 'text-[#B45309]'
                          }`}
                        >
                          {tool.published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            title="Open tool page"
                            onClick={() => onOpenTool(tool.slug)}
                            className="p-1.5 text-[#4B5563] hover:text-[#1D4ED8] rounded-md hover:bg-[#EFF6FF]"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title={tool.published ? 'Hide from grid' : 'Publish to grid'}
                            onClick={() => void handleTogglePublished(tool)}
                            className="p-1.5 text-[#4B5563] hover:text-[#111318] rounded-md hover:bg-[#F1F3F6]"
                          >
                            {tool.published ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            title="Edit tool"
                            onClick={() => openEditModal(tool)}
                            className="p-1.5 text-[#4B5563] hover:text-[#1D4ED8] rounded-md hover:bg-[#EFF6FF]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === tool.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDelete(tool.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-[#B91C1C] hover:bg-red-800 rounded-md ml-1"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              title="Delete tool"
                              onClick={() => setConfirmDeleteId(tool.id)}
                              className="p-1.5 text-[#4B5563] hover:text-[#B91C1C] rounded-md hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#E4E7EC]">
              <h2 className="text-sm font-semibold text-[#111318]">Authorized Administrators</h2>
            </div>
            <div className="divide-y divide-[#E4E7EC] text-sm">
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-[#111318]">{BOOTSTRAPPED_ADMIN_EMAIL}</p>
                  <p className="text-xs text-[#6B7280]">Primary owner</p>
                </div>
                <span className="text-xs text-[#6B7280]">Protected</span>
              </div>
              {admins.map((member) => (
                <div key={member.uid} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium text-[#111318] truncate">{member.email}</p>
                    <p className="text-xs font-mono text-[#6B7280] truncate">
                      {member.uid} {member.note ? `· ${member.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeAdminMember(member.uid);
                      await loadData();
                    }}
                    className="p-1.5 text-[#4B5563] hover:text-[#B91C1C] rounded-md hover:bg-red-50 shrink-0"
                    aria-label="Remove admin"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleAddAdmin}
            className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4 h-fit"
          >
            <h2 className="text-sm font-semibold text-[#111318]">Add Admin by User ID</h2>
            <div>
              <label htmlFor="adm-uid" className="block text-xs font-medium text-[#4B5563] mb-1">
                Firebase Auth UID
              </label>
              <input
                id="adm-uid"
                type="text"
                required
                value={newAdminUid}
                onChange={(e) => setNewAdminUid(e.target.value)}
                placeholder="Paste user UID"
                className="w-full px-3 py-2 text-sm font-mono border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="adm-email" className="block text-xs font-medium text-[#4B5563] mb-1">
                Email Address
              </label>
              <input
                id="adm-email"
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="adm-note" className="block text-xs font-medium text-[#4B5563] mb-1">
                Note (Optional)
              </label>
              <input
                id="adm-note"
                type="text"
                maxLength={TOOL_LIMITS.noteMax}
                value={newAdminNote}
                onChange={(e) => setNewAdminNote(e.target.value)}
                placeholder="e.g. Content editor"
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={savingAdmin}
              className="w-full px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg"
            >
              {savingAdmin ? 'Adding…' : 'Grant Admin Access'}
            </button>
          </form>
        </section>
      )}

      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tool-modal-title"
          className="fixed inset-0 z-50 bg-[#111318]/40 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <form
            onSubmit={handleSaveTool}
            className="w-full max-w-2xl bg-white border border-[#E4E7EC] rounded-2xl p-6 sm:p-8 space-y-5 my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E4E7EC]">
              <h2 id="tool-modal-title" className="font-display text-xl font-bold text-[#111318]">
                {editingId ? 'Edit Tool' : 'Add New Tool'}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 text-[#6B7280] hover:text-[#111318] rounded-lg hover:bg-[#F1F3F6]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <p role="alert" className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tool-title" className="block text-xs font-medium text-[#4B5563] mb-1">
                  Tool Title
                </label>
                <input
                  id="tool-title"
                  type="text"
                  required
                  maxLength={TOOL_LIMITS.titleMax}
                  value={form.title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      title: nextTitle,
                      slug: !slugTouched && !editingId ? slugify(nextTitle) : prev.slug,
                    }));
                  }}
                  placeholder="e.g. PNG to WebP Fast"
                  className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="tool-slug" className="block text-xs font-medium text-[#4B5563] mb-1">
                  Page Slug (URL path)
                </label>
                <input
                  id="tool-slug"
                  type="text"
                  required
                  disabled={Boolean(editingId)}
                  maxLength={TOOL_LIMITS.slugMax}
                  value={form.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setForm((prev) => ({ ...prev, slug: slugify(e.target.value) }));
                  }}
                  placeholder="png-to-webp-fast"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E4E7EC] rounded-lg disabled:bg-[#F8F9FB] disabled:text-[#6B7280]"
                />
              </div>

              <div>
                <label htmlFor="tool-cat" className="block text-xs font-medium text-[#4B5563] mb-1">
                  Category
                </label>
                <select
                  id="tool-cat"
                  value={form.category}
                  onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value as ToolCategory }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
                >
                  {TOOL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tool-order" className="block text-xs font-medium text-[#4B5563] mb-1">
                  Sort Order
                </label>
                <input
                  id="tool-order"
                  type="number"
                  min={0}
                  max={10000}
                  value={form.order}
                  onChange={(e) => setForm((prev) => ({ ...prev, order: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E4E7EC] rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="tool-in" className="block text-xs font-medium text-[#4B5563] mb-1">
                  Input Format Label
                </label>
                <input
                  id="tool-in"
                  type="text"
                  required
                  maxLength={TOOL_LIMITS.inputFormatMax}
                  value={form.inputFormat}
                  onChange={(e) => setForm((prev) => ({ ...prev, inputFormat: e.target.value }))}
                  placeholder="CSV"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E4E7EC] rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="tool-out" className="block text-xs font-medium text-[#4B5563] mb-1">
                  Output Format Label
                </label>
                <input
                  id="tool-out"
                  type="text"
                  required
                  maxLength={TOOL_LIMITS.outputFormatMax}
                  value={form.outputFormat}
                  onChange={(e) => setForm((prev) => ({ ...prev, outputFormat: e.target.value }))}
                  placeholder="JSON"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E4E7EC] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tool-engine" className="block text-xs font-medium text-[#4B5563] mb-1">
                Processing Engine
              </label>
              <select
                id="tool-engine"
                value={form.engine}
                onChange={(e) => setForm((prev) => ({ ...prev, engine: e.target.value as ToolEngine }))}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
              >
                {TOOL_ENGINES.map((eng) => (
                  <option key={eng.value} value={eng.value}>
                    {eng.label} — {eng.summary}
                  </option>
                ))}
              </select>
            </div>

            {form.engine === 'external-link' && (
              <div>
                <label htmlFor="tool-url" className="block text-xs font-medium text-[#4B5563] mb-1">
                  External HTTPS URL
                </label>
                <input
                  id="tool-url"
                  type="url"
                  required
                  maxLength={TOOL_LIMITS.externalUrlMax}
                  value={form.externalUrl}
                  onChange={(e) => setForm((prev) => ({ ...prev, externalUrl: e.target.value }))}
                  placeholder="https://example.com/tool"
                  className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
                />
              </div>
            )}

            {(form.engine === 'image-compressor' ||
              form.engine === 'image-converter' ||
              form.engine === 'pdf-to-jpg') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="tool-target" className="block text-xs font-medium text-[#4B5563] mb-1">
                    Default Target Format
                  </label>
                  <select
                    id="tool-target"
                    value={form.targetFormat}
                    onChange={(e) => setForm((prev) => ({ ...prev, targetFormat: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
                  >
                    <option value="image/webp">WebP</option>
                    <option value="image/jpeg">JPG</option>
                    <option value="image/png">PNG</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="tool-qual" className="block text-xs font-medium text-[#4B5563] mb-1">
                    Default Quality ({form.defaultQuality}%)
                  </label>
                  <input
                    id="tool-qual"
                    type="range"
                    min={10}
                    max={100}
                    value={form.defaultQuality}
                    onChange={(e) => setForm((prev) => ({ ...prev, defaultQuality: Number(e.target.value) }))}
                    className="w-full accent-[#1D4ED8] mt-2"
                  />
                </div>
              </div>
            )}

            <div>
              <span className="block text-xs font-medium text-[#4B5563] mb-2">Icon</span>
              <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
                {TOOL_ICONS.map((iconName) => (
                  <button
                    key={iconName}
                    type="button"
                    aria-label={iconName}
                    onClick={() => setForm((prev) => ({ ...prev, icon: iconName as ToolIconName }))}
                    className={`h-10 rounded-lg border flex items-center justify-center transition-colors ${
                      form.icon === iconName
                        ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1D4ED8]'
                        : 'bg-white border-[#E4E7EC] text-[#4B5563] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <ToolIcon name={iconName} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="tool-short" className="block text-xs font-medium text-[#4B5563] mb-1">
                Short Description (Card summary)
              </label>
              <textarea
                id="tool-short"
                rows={2}
                required
                maxLength={TOOL_LIMITS.shortDescriptionMax}
                value={form.shortDescription}
                onChange={(e) => setForm((prev) => ({ ...prev, shortDescription: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="tool-long" className="block text-xs font-medium text-[#4B5563] mb-1">
                Detailed Description (Tool page)
              </label>
              <textarea
                id="tool-long"
                rows={3}
                maxLength={TOOL_LIMITS.longDescriptionMax}
                value={form.longDescription}
                onChange={(e) => setForm((prev) => ({ ...prev, longDescription: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[#111318] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.published}
                  onChange={(e) => setForm((prev) => ({ ...prev, published: e.target.checked }))}
                  className="rounded accent-[#1D4ED8]"
                />
                Published on grid
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-[#111318] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm((prev) => ({ ...prev, featured: e.target.checked }))}
                  className="rounded accent-[#1D4ED8]"
                />
                Mark as featured
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E4E7EC]">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#4B5563] hover:text-[#111318] rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {editingId ? 'Save Changes' : 'Create Tool'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
