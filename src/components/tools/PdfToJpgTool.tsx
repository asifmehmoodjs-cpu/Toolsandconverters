import { useState } from 'react';
import { Archive, Download, Loader2, Trash2 } from 'lucide-react';
import { pdfjsLib } from '../../lib/pdfWorker';
import { downloadBlob, downloadZip, replaceExtension } from '../../lib/download';
import { formatBytes } from '../../types/tool';
import { FileDropzone } from '../FileDropzone';

interface RenderedPage {
  pageNumber: number;
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

interface PdfToJpgToolProps {
  defaultFormat?: string;
  defaultQuality?: number;
}

export function PdfToJpgTool({ defaultFormat = 'image/jpeg', defaultQuality = 90 }: PdfToJpgToolProps) {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>(
    defaultFormat === 'image/png' ? 'image/png' : 'image/jpeg',
  );
  const [quality, setQuality] = useState<number>(Math.min(100, Math.max(20, defaultQuality)));
  const [scale, setScale] = useState<number>(2);
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    if (!picked.type.includes('pdf') && !picked.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid PDF file.');
      return;
    }
    setError(null);
    setFile(picked);
    setPages([]);
    setProgress(null);
  };

  const renderPdf = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setPages([]);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const total = pdf.numPages;
      const results: RenderedPage[] = [];

      for (let i = 1; i <= total; i += 1) {
        setProgress({ current: i, total });
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas rendering context unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, canvasContext: ctx, viewport }).promise;

        const q = format === 'image/jpeg' ? quality / 100 : undefined;
        const dataUrl = canvas.toDataURL(format, q);
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to encode page image.'))),
            format,
            q,
          );
        });

        results.push({
          pageNumber: i,
          dataUrl,
          blob,
          width: canvas.width,
          height: canvas.height,
        });
      }

      setPages(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to render this PDF.');
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  const ext = format === 'image/png' ? 'png' : 'jpg';
  const baseName = file ? replaceExtension(file.name, '').replace(/\.$/, '') : 'document';

  const handleDownloadAll = async () => {
    if (pages.length === 0) return;
    const entries = pages.map((p) => ({
      name: `${baseName}-page-${String(p.pageNumber).padStart(2, '0')}.${ext}`,
      blob: p.blob,
    }));
    await downloadZip(entries, `${baseName}-images.zip`);
  };

  return (
    <div className="space-y-6">
      {!file ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          label="Drop a PDF file to convert"
          hint="Every page will render locally in your browser to JPG or PNG."
          onFilesSelected={handleFile}
        />
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
            <div className="min-w-0">
              <p className="font-medium text-[#111318] truncate">{file.name}</p>
              <p className="text-xs font-mono tabular-nums text-[#6B7280] mt-0.5">
                {formatBytes(file.size)} · {pages.length > 0 ? `${pages.length} rendered pages` : 'Ready to render'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#4B5563] hover:text-[#B91C1C] border border-[#E4E7EC] rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Remove
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-2">Output Format</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                <button
                  type="button"
                  onClick={() => setFormat('image/jpeg')}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                    format === 'image/jpeg' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280] hover:text-[#111318]'
                  }`}
                >
                  JPG
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('image/png')}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                    format === 'image/png' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280] hover:text-[#111318]'
                  }`}
                >
                  PNG
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5563] mb-2">Resolution Scale</label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                {[1, 2, 3].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setScale(val)}
                    className={`px-2 py-1.5 text-sm font-mono tabular-nums font-medium rounded-md transition-colors ${
                      scale === val ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280] hover:text-[#111318]'
                    }`}
                  >
                    {val}x
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="pdf-jpg-quality"
                className="flex items-center justify-between text-xs font-medium text-[#4B5563] mb-2"
              >
                <span>JPG Quality</span>
                <span className="font-mono tabular-nums text-[#111318]">
                  {format === 'image/png' ? 'Lossless' : `${quality}%`}
                </span>
              </label>
              <input
                id="pdf-jpg-quality"
                type="range"
                min={30}
                max={100}
                step={2}
                value={quality}
                disabled={format === 'image/png'}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-[#1D4ED8] mt-1.5 disabled:opacity-40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={processing}
              onClick={renderPdf}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors"
            >
              {processing && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {processing && progress
                ? `Rendering page ${progress.current} of ${progress.total}`
                : pages.length > 0
                ? `Re-render as ${ext.toUpperCase()}`
                : `Convert to ${ext.toUpperCase()}`}
            </button>

            {pages.length > 1 && (
              <button
                type="button"
                onClick={handleDownloadAll}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors"
              >
                <Archive className="w-4 h-4" aria-hidden="true" />
                Download All (ZIP)
              </button>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              {error}
            </p>
          )}
        </div>
      )}

      {pages.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {pages.map((p) => (
            <div key={p.pageNumber} className="bg-white border border-[#E4E7EC] rounded-xl overflow-hidden flex flex-col">
              <div className="bg-[#F1F3F6] p-4 flex items-center justify-center border-b border-[#E4E7EC] aspect-[4/3]">
                <img
                  src={p.dataUrl}
                  alt={`Rendered page ${p.pageNumber}`}
                  className="max-h-full max-w-full object-contain border border-[#E4E7EC] bg-white"
                />
              </div>
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="text-xs font-mono tabular-nums text-[#4B5563]">
                  <p className="font-medium text-[#111318] font-sans text-sm">Page {p.pageNumber}</p>
                  <p>{p.width}×{p.height} · {formatBytes(p.blob.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadBlob(p.blob, `${baseName}-page-${String(p.pageNumber).padStart(2, '0')}.${ext}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  {ext.toUpperCase()}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
