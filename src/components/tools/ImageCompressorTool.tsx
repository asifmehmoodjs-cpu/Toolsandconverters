import { useEffect, useState } from 'react';
import { Archive, Download, Loader2, Plus, Trash2 } from 'lucide-react';
import { downloadBlob, downloadZip, replaceExtension } from '../../lib/download';
import { formatBytes } from '../../types/tool';
import { FileDropzone } from '../FileDropzone';

type ImageMime = 'image/webp' | 'image/jpeg' | 'image/png';

interface ImageEntry {
  id: string;
  file: File;
  originalUrl: string;
  width: number;
  height: number;
  outputBlob: Blob | null;
  outputUrl: string | null;
  outputWidth: number;
  outputHeight: number;
}

interface ImageCompressorToolProps {
  mode: 'compress' | 'convert';
  defaultFormat?: string;
  defaultQuality?: number;
}

function normalizeMime(input?: string): ImageMime {
  if (input === 'image/png' || input === 'png') return 'image/png';
  if (input === 'image/jpeg' || input === 'jpg' || input === 'jpeg') return 'image/jpeg';
  return 'image/webp';
}

function mimeToExt(mime: ImageMime): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpg';
  return 'webp';
}

async function processImageFile(
  file: File,
  format: ImageMime,
  quality: number,
  maxWidth: number,
  matteColor: string,
): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = maxWidth > 0 && bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas rendering context unavailable.');

  if (format === 'image/jpeg') {
    ctx.fillStyle = matteColor;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode image.'))),
      format,
      format === 'image/png' ? undefined : quality / 100,
    );
  });

  return { blob, width, height };
}

export function ImageCompressorTool({
  mode,
  defaultFormat,
  defaultQuality = mode === 'compress' ? 72 : 92,
}: ImageCompressorToolProps) {
  const [entries, setEntries] = useState<ImageEntry[]>([]);
  const [format, setFormat] = useState<ImageMime>(normalizeMime(defaultFormat));
  const [quality, setQuality] = useState<number>(Math.min(100, Math.max(10, defaultQuality)));
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [matteColor, setMatteColor] = useState<string>('#FFFFFF');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      entries.forEach((entry) => {
        URL.revokeObjectURL(entry.originalUrl);
        if (entry.outputUrl) URL.revokeObjectURL(entry.outputUrl);
      });
    };
  }, []);

  const runBatch = async (
    items: ImageEntry[],
    nextFormat: ImageMime,
    nextQuality: number,
    nextMaxWidth: number,
    nextMatte: string,
  ) => {
    if (items.length === 0) return;
    setProcessing(true);
    setError(null);
    try {
      const updated = await Promise.all(
        items.map(async (item) => {
          const result = await processImageFile(
            item.file,
            nextFormat,
            nextQuality,
            nextMaxWidth,
            nextMatte,
          );
          if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
          return {
            ...item,
            outputBlob: result.blob,
            outputUrl: URL.createObjectURL(result.blob),
            outputWidth: result.width,
            outputHeight: result.height,
          };
        }),
      );
      setEntries(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process selected images.');
    } finally {
      setProcessing(false);
    }
  };

  const handleAddFiles = async (files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) {
      setError('Select valid image files (JPG, PNG, WebP, or GIF).');
      return;
    }
    setError(null);
    try {
      const newEntries: ImageEntry[] = await Promise.all(
        valid.map(async (file) => {
          const bitmap = await createImageBitmap(file);
          return {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            file,
            originalUrl: URL.createObjectURL(file),
            width: bitmap.width,
            height: bitmap.height,
            outputBlob: null,
            outputUrl: null,
            outputWidth: bitmap.width,
            outputHeight: bitmap.height,
          };
        }),
      );
      const combined = [...entries, ...newEntries];
      setEntries(combined);
      await runBatch(combined, format, quality, maxWidth, matteColor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load image.');
    }
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => {
      const target = prev.find((e) => e.id === id);
      if (target) {
        URL.revokeObjectURL(target.originalUrl);
        if (target.outputUrl) URL.revokeObjectURL(target.outputUrl);
      }
      return prev.filter((e) => e.id !== id);
    });
  };

  const totalOriginal = entries.reduce((sum, e) => sum + e.file.size, 0);
  const totalOutput = entries.reduce((sum, e) => sum + (e.outputBlob?.size ?? 0), 0);
  const savedPct =
    totalOriginal > 0 && totalOutput > 0
      ? Math.round(((totalOriginal - totalOutput) / totalOriginal) * 100)
      : 0;
  const ext = mimeToExt(format);

  const handleDownloadAll = async () => {
    const ready = entries.filter((e) => e.outputBlob);
    if (ready.length === 0) return;
    await downloadZip(
      ready.map((e) => ({
        name: replaceExtension(e.file.name, ext),
        blob: e.outputBlob!,
      })),
      `filecraft-${mode === 'compress' ? 'compressed' : 'converted'}.zip`,
    );
  };

  return (
    <div className="space-y-6">
      {entries.length === 0 ? (
        <FileDropzone
          accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
          multiple
          label={
            mode === 'compress'
              ? 'Drop images to compress'
              : 'Drop images to convert format'
          }
          hint="Supports batch processing across JPG, PNG, WebP, and BMP right in your browser."
          onFilesSelected={(files) => void handleAddFiles(files)}
        />
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5 pb-5 border-b border-[#E4E7EC]">
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-2">Output Format</label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                {(['image/webp', 'image/jpeg', 'image/png'] as ImageMime[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFormat(m)}
                    className={`px-2 py-1.5 text-xs font-mono font-medium rounded-md transition-colors ${
                      format === m ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280] hover:text-[#111318]'
                    }`}
                  >
                    {mimeToExt(m).toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="img-quality"
                className="flex items-center justify-between text-xs font-medium text-[#4B5563] mb-2"
              >
                <span>Quality</span>
                <span className="font-mono tabular-nums text-[#111318]">
                  {format === 'image/png' ? 'Lossless' : `${quality}%`}
                </span>
              </label>
              <input
                id="img-quality"
                type="range"
                min={10}
                max={100}
                step={2}
                value={quality}
                disabled={format === 'image/png'}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-[#1D4ED8] mt-1.5 disabled:opacity-40"
              />
            </div>

            <div>
              <label htmlFor="img-maxw" className="block text-xs font-medium text-[#4B5563] mb-2">
                Max Width
              </label>
              <select
                id="img-maxw"
                value={maxWidth}
                onChange={(e) => setMaxWidth(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E4E7EC] rounded-lg"
              >
                <option value={0}>Keep original</option>
                <option value={2560}>2560 px (QHD)</option>
                <option value={1920}>1920 px (Full HD)</option>
                <option value={1280}>1280 px (Web)</option>
                <option value={800}>800 px (Compact)</option>
              </select>
            </div>

            <div>
              <label htmlFor="img-matte" className="block text-xs font-medium text-[#4B5563] mb-2">
                JPG Backdrop Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="img-matte"
                  type="color"
                  value={matteColor}
                  disabled={format !== 'image/jpeg'}
                  onChange={(e) => setMatteColor(e.target.value)}
                  className="h-9 w-12 rounded border border-[#E4E7EC] bg-white cursor-pointer disabled:opacity-40"
                />
                <span className="text-xs font-mono text-[#6B7280]">
                  {format === 'image/jpeg' ? matteColor.toUpperCase() : 'Transparent'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={processing}
                onClick={() => void runBatch(entries, format, quality, maxWidth, matteColor)}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
              >
                {processing && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {processing ? 'Processing…' : 'Apply Settings'}
              </button>

              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg cursor-pointer transition-colors">
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Images
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/bmp,.jpg,.jpeg,.png,.webp,.bmp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void handleAddFiles(Array.from(e.target.files));
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {totalOutput > 0 && (
                <div className="text-xs font-mono tabular-nums text-[#4B5563]">
                  <span>{formatBytes(totalOriginal)}</span>
                  <span className="mx-1.5">→</span>
                  <span className="text-[#111318] font-medium">{formatBytes(totalOutput)}</span>
                  <span className={`ml-2 ${savedPct >= 0 ? 'text-[#047857]' : 'text-[#B45309]'}`}>
                    ({savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`})
                  </span>
                </div>
              )}
              {entries.length > 1 && totalOutput > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadAll}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors"
                >
                  <Archive className="w-4 h-4" aria-hidden="true" />
                  Download ZIP
                </button>
              )}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              {error}
            </p>
          )}

          <div className="divide-y divide-[#E4E7EC] pt-1">
            {entries.map((entry) => {
              const delta =
                entry.outputBlob && entry.file.size > 0
                  ? Math.round(((entry.file.size - entry.outputBlob.size) / entry.file.size) * 100)
                  : null;
              return (
                <div key={entry.id} className="py-4 flex flex-wrap items-center gap-4">
                  <img
                    src={entry.outputUrl ?? entry.originalUrl}
                    alt={entry.file.name}
                    className="w-16 h-16 rounded-lg object-cover border border-[#E4E7EC] checkerboard-bg shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#111318] truncate">{entry.file.name}</p>
                    <p className="text-xs font-mono tabular-nums text-[#6B7280] mt-1">
                      {entry.width}×{entry.height} ({formatBytes(entry.file.size)})
                      {entry.outputBlob && (
                        <>
                          {' → '}
                          <span className="text-[#111318]">
                            {entry.outputWidth}×{entry.outputHeight} ({formatBytes(entry.outputBlob.size)})
                          </span>
                          {delta !== null && (
                            <span className={`ml-2 ${delta >= 0 ? 'text-[#047857]' : 'text-[#B45309]'}`}>
                              {delta >= 0 ? `Saved ${delta}%` : `+${Math.abs(delta)}%`}
                            </span>
                          )}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {entry.outputBlob && (
                      <button
                        type="button"
                        onClick={() => downloadBlob(entry.outputBlob!, replaceExtension(entry.file.name, ext))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        {ext.toUpperCase()}
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Remove image"
                      onClick={() => removeEntry(entry.id)}
                      className="p-2 text-[#6B7280] hover:text-[#B91C1C] rounded-lg hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
