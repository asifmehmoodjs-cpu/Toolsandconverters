import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Loader2, Plus, Trash2 } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../types/tool';
import { FileDropzone } from '../FileDropzone';

interface SelectedImage {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
}

type PageSizeOption = 'fit' | 'a4' | 'letter';
type OrientationOption = 'auto' | 'portrait' | 'landscape';

const PAGE_DIMS: Record<'a4' | 'letter', [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

function loadImage(file: File): Promise<{ url: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => resolve({ url, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to read image: ${file.name}`));
    };
    img.src = url;
  });
}

async function fileToPngOrJpgBytes(file: File): Promise<{ bytes: Uint8Array; kind: 'png' | 'jpg' }> {
  if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
    return { bytes: new Uint8Array(await file.arrayBuffer()), kind: 'jpg' };
  }
  if (file.type === 'image/png') {
    return { bytes: new Uint8Array(await file.arrayBuffer()), kind: 'png' };
  }
  // Convert WebP or other browser-supported formats via canvas
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to transcode image.'))), 'image/jpeg', 0.92);
  });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: 'jpg' };
}

export function JpgToPdfTool() {
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeOption>('a4');
  const [orientation, setOrientation] = useState<OrientationOption>('auto');
  const [margin, setMargin] = useState<number>(24);
  const [outputName, setOutputName] = useState('images-bundle.pdf');
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultSize, setResultSize] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      images.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const addFiles = async (files: File[]) => {
    setError(null);
    setResultSize(null);
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) {
      setError('Select JPG, PNG, or WebP image files.');
      return;
    }
    try {
      const loaded = await Promise.all(
        valid.map(async (file) => {
          const info = await loadImage(file);
          return {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            file,
            previewUrl: info.url,
            width: info.width,
            height: info.height,
          };
        }),
      );
      setImages((prev) => [...prev, ...loaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load images.');
    }
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
    setResultSize(null);
  };

  const moveImage = (index: number, delta: number) => {
    setImages((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const buildPdf = async () => {
    if (images.length === 0) return;
    setBuilding(true);
    setError(null);
    try {
      const pdfDoc = await PDFDocument.create();

      for (const item of images) {
        const { bytes, kind } = await fileToPngOrJpgBytes(item.file);
        const embedded = kind === 'png' ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
        const imgW = embedded.width;
        const imgH = embedded.height;

        if (pageSize === 'fit') {
          const page = pdfDoc.addPage([imgW + margin * 2, imgH + margin * 2]);
          page.drawImage(embedded, { x: margin, y: margin, width: imgW, height: imgH });
        } else {
          const [baseW, baseH] = PAGE_DIMS[pageSize];
          const isLandscape =
            orientation === 'landscape' || (orientation === 'auto' && imgW > imgH);
          const pageW = isLandscape ? baseH : baseW;
          const pageH = isLandscape ? baseW : baseH;
          const page = pdfDoc.addPage([pageW, pageH]);

          const availW = Math.max(20, pageW - margin * 2);
          const availH = Math.max(20, pageH - margin * 2);
          const ratio = Math.min(availW / imgW, availH / imgH);
          const drawW = imgW * ratio;
          const drawH = imgH * ratio;
          const x = (pageW - drawW) / 2;
          const y = (pageH - drawH) / 2;

          page.drawImage(embedded, { x, y, width: drawW, height: drawH });
        }
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      setResultSize(blob.size);
      const finalName = outputName.trim().toLowerCase().endsWith('.pdf')
        ? outputName.trim()
        : `${outputName.trim() || 'images-bundle'}.pdf`;
      downloadBlob(blob, finalName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build PDF document.');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="space-y-6">
      {images.length === 0 ? (
        <FileDropzone
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          multiple
          label="Drop JPG, PNG, or WebP images"
          hint="Add multiple images to merge them into one multi-page PDF document."
          onFilesSelected={addFiles}
        />
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pb-5 border-b border-[#E4E7EC]">
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1.5">Page Size</label>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as PageSizeOption)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
              >
                <option value="a4">A4 (210 × 297 mm)</option>
                <option value="letter">US Letter (8.5 × 11 in)</option>
                <option value="fit">Fit to image size</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1.5">Orientation</label>
              <select
                value={orientation}
                disabled={pageSize === 'fit'}
                onChange={(e) => setOrientation(e.target.value as OrientationOption)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg disabled:opacity-50"
              >
                <option value="auto">Auto match image</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-1.5">Page Margin</label>
              <select
                value={margin}
                onChange={(e) => setMargin(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
              >
                <option value={0}>None (0 pt)</option>
                <option value={24}>Small (24 pt)</option>
                <option value={48}>Large (48 pt)</option>
              </select>
            </div>
            <div>
              <label htmlFor="jpg-pdf-name" className="block text-xs font-medium text-[#4B5563] mb-1.5">
                Output Filename
              </label>
              <input
                id="jpg-pdf-name"
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
              />
            </div>
          </div>

          <div className="divide-y divide-[#E4E7EC]">
            {images.map((item, idx) => (
              <div key={item.id} className="py-3 flex items-center gap-4">
                <span className="text-xs font-mono tabular-nums text-[#6B7280] w-6 shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="w-12 h-12 rounded-md object-cover border border-[#E4E7EC] bg-[#F1F3F6] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#111318] truncate">{item.file.name}</p>
                  <p className="text-xs font-mono tabular-nums text-[#6B7280]">
                    {item.width}×{item.height} · {formatBytes(item.file.size)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={idx === 0}
                    onClick={() => moveImage(idx, -1)}
                    className="p-2 text-[#4B5563] hover:text-[#111318] disabled:opacity-30 rounded-lg hover:bg-[#F1F3F6]"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={idx === images.length - 1}
                    onClick={() => moveImage(idx, 1)}
                    className="p-2 text-[#4B5563] hover:text-[#111318] disabled:opacity-30 rounded-lg hover:bg-[#F1F3F6]"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() => removeImage(item.id)}
                    className="p-2 text-[#4B5563] hover:text-[#B91C1C] rounded-lg hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#E4E7EC]">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg cursor-pointer transition-colors">
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add More Images
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void addFiles(Array.from(e.target.files));
                  e.target.value = '';
                }}
              />
            </label>

            <div className="flex items-center gap-4">
              {resultSize !== null && (
                <span className="text-xs font-mono tabular-nums text-[#047857]">
                  Saved PDF ({formatBytes(resultSize)})
                </span>
              )}
              <button
                type="button"
                disabled={building}
                onClick={buildPdf}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
              >
                {building ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
                {building ? 'Creating PDF…' : `Create PDF (${images.length} ${images.length === 1 ? 'page' : 'pages'})`}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
