import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { DEFAULT_TOOLS } from '../data/defaultTools';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  AdminMember,
  ToolFormInput,
  ToolItem,
} from '../types/tool';

function mapToolDoc(id: string, data: Record<string, unknown>): ToolItem {
  return {
    id,
    title: String(data.title ?? ''),
    slug: String(data.slug ?? id),
    category: (data.category as ToolItem['category']) ?? 'Utilities',
    shortDescription: String(data.shortDescription ?? ''),
    longDescription: String(data.longDescription ?? ''),
    inputFormat: String(data.inputFormat ?? ''),
    outputFormat: String(data.outputFormat ?? ''),
    icon: (data.icon as ToolItem['icon']) ?? 'Wrench',
    engine: (data.engine as ToolItem['engine']) ?? 'image-converter',
    targetFormat: String(data.targetFormat ?? ''),
    defaultQuality: Number(data.defaultQuality ?? 85),
    externalUrl: String(data.externalUrl ?? ''),
    published: Boolean(data.published),
    featured: Boolean(data.featured),
    order: Number(data.order ?? 100),
    ownerId: String(data.ownerId ?? ''),
    createdAt: (data.createdAt as Timestamp) ?? null,
    updatedAt: (data.updatedAt as Timestamp) ?? null,
  };
}

function sortTools(list: ToolItem[]): ToolItem[] {
  return [...list].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title);
  });
}

export async function fetchPublicTools(): Promise<{ tools: ToolItem[]; initialized: boolean }> {
  let initialized = false;
  try {
    const configSnap = await getDoc(doc(db, 'config', 'catalog'));
    if (configSnap.exists()) {
      initialized = Boolean(configSnap.data().initialized);
    }
  } catch (err) {
    console.warn('Could not read catalog config, using defaults merged with published tools:', err);
  }

  let remoteTools: ToolItem[] = [];
  try {
    const q = query(
      collection(db, 'tools'),
      where('published', '==', true),
      limit(100),
    );
    const snap = await getDocs(q);
    remoteTools = snap.docs.map((d) => mapToolDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tools');
  }

  if (initialized) {
    return { tools: sortTools(remoteTools), initialized: true };
  }

  // Merge remote published tools with built-in starter tools when catalog is not yet initialized
  const bySlug = new Map<string, ToolItem>();
  for (const t of DEFAULT_TOOLS) {
    bySlug.set(t.slug, t);
  }
  for (const rt of remoteTools) {
    bySlug.set(rt.slug, rt);
  }
  return { tools: sortTools(Array.from(bySlug.values())), initialized: false };
}

export async function fetchAdminTools(): Promise<{ tools: ToolItem[]; initialized: boolean }> {
  let initialized = false;
  try {
    const configSnap = await getDoc(doc(db, 'config', 'catalog'));
    if (configSnap.exists()) {
      initialized = Boolean(configSnap.data().initialized);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'config/catalog');
  }

  try {
    const q = query(collection(db, 'tools'), limit(100));
    const snap = await getDocs(q);
    const remote = snap.docs.map((d) => mapToolDoc(d.id, d.data() as Record<string, unknown>));
    return { tools: sortTools(remote), initialized };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tools');
  }
}

export async function checkIsUserAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function initializeCatalogWithDefaults(userId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const tool of DEFAULT_TOOLS) {
      const ref = doc(db, 'tools', tool.slug);
      batch.set(ref, {
        title: tool.title.slice(0, 80),
        slug: tool.slug.slice(0, 80),
        category: tool.category,
        shortDescription: tool.shortDescription.slice(0, 180),
        longDescription: tool.longDescription.slice(0, 1200),
        inputFormat: tool.inputFormat.slice(0, 40),
        outputFormat: tool.outputFormat.slice(0, 40),
        icon: tool.icon,
        engine: tool.engine,
        targetFormat: tool.targetFormat.slice(0, 20),
        defaultQuality: Math.min(100, Math.max(10, Math.round(tool.defaultQuality))),
        externalUrl: tool.externalUrl.slice(0, 500),
        published: tool.published,
        featured: tool.featured,
        order: Math.min(10000, Math.max(0, Math.round(tool.order))),
        ownerId: userId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'config', 'catalog'), {
      initialized: true,
      updatedBy: userId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'tools');
  }
}

export async function createTool(input: ToolFormInput, userId: string): Promise<string> {
  const id = input.slug.trim();
  const path = `tools/${id}`;
  try {
    await setDoc(doc(db, 'tools', id), {
      title: input.title.trim().slice(0, 80),
      slug: id.slice(0, 80),
      category: input.category,
      shortDescription: input.shortDescription.trim().slice(0, 180),
      longDescription: input.longDescription.trim().slice(0, 1200),
      inputFormat: input.inputFormat.trim().slice(0, 40),
      outputFormat: input.outputFormat.trim().slice(0, 40),
      icon: input.icon,
      engine: input.engine,
      targetFormat: input.targetFormat.trim().slice(0, 20),
      defaultQuality: Math.min(100, Math.max(10, Math.round(input.defaultQuality))),
      externalUrl: input.externalUrl.trim().slice(0, 500),
      published: input.published,
      featured: input.featured,
      order: Math.min(10000, Math.max(0, Math.round(input.order))),
      ownerId: userId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTool(id: string, input: ToolFormInput): Promise<void> {
  const path = `tools/${id}`;
  try {
    await updateDoc(doc(db, 'tools', id), {
      title: input.title.trim().slice(0, 80),
      slug: input.slug.trim().slice(0, 80),
      category: input.category,
      shortDescription: input.shortDescription.trim().slice(0, 180),
      longDescription: input.longDescription.trim().slice(0, 1200),
      inputFormat: input.inputFormat.trim().slice(0, 40),
      outputFormat: input.outputFormat.trim().slice(0, 40),
      icon: input.icon,
      engine: input.engine,
      targetFormat: input.targetFormat.trim().slice(0, 20),
      defaultQuality: Math.min(100, Math.max(10, Math.round(input.defaultQuality))),
      externalUrl: input.externalUrl.trim().slice(0, 500),
      published: input.published,
      featured: input.featured,
      order: Math.min(10000, Math.max(0, Math.round(input.order))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleToolPublished(id: string, nextPublished: boolean): Promise<void> {
  const path = `tools/${id}`;
  try {
    await updateDoc(doc(db, 'tools', id), {
      published: nextPublished,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTool(id: string): Promise<void> {
  const path = `tools/${id}`;
  try {
    await deleteDoc(doc(db, 'tools', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchAdmins(): Promise<AdminMember[]> {
  try {
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: d.id,
        email: String(data.email ?? ''),
        note: String(data.note ?? ''),
        addedBy: String(data.addedBy ?? ''),
        createdAt: (data.createdAt as Timestamp) ?? null,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admins');
  }
}

export async function addAdminMember(
  uid: string,
  email: string,
  note: string,
  addedBy: string,
): Promise<void> {
  const cleanUid = uid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      email: email.trim().slice(0, 200),
      note: note.trim().slice(0, 200),
      addedBy,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeAdminMember(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
