import { useState } from 'react';
import { ArrowDown, ArrowUp, Download, Loader2, Plus, Trash2 } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { downloadBlob, replaceExtension } from '../../lib/download';
import { formatBytes } from '../../types/tool';
import { FileDropzone } from '../FileDropzone';

interface PdfEntry {
  id: string;
  file: File;
  pageCount: number;
}

function parsePageRanges(spec: string, totalPages: number): number[] {
  const result = new Set<number>();
  const parts = spec.split(',').map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    if (part.includes('-')) {
      const [startStr, endStr] = part.split('-').map((s) => s.trim());
      const start = Math.max(1, parseInt(startStr, 10));
      const end = Math.min(totalPages, parseInt(endStr, 10));
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
        for (let i = start; i <= end; i += 1) result.add(i - 1);
      }
    } else {
      const num = parseInt(part, 10);
      if (!Number.isNaN(num) && num >= 1 && num <= totalPages) {
        result.add(num - 1);
      }
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export function PdfMergeSplitTool() {
  const [mode, setMode] = useState<'merge' | 'split'>('merge');
  const [pdfs, setPdfs] = useState<PdfEntry[]>([]);
  const [rangeInput, setRangeInput] = useState('1-2');
  const [outputName, setOutputName] = useState('merged-document.pdf');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addFiles = async (files: File[]) => {
    setError(null);
    const valid = files.filter((f) => f.type.includes('pdf') || f.name.toLowerCase().endsWith('.pdf'));
    if (valid.length === 0) {
      setError('Please select valid PDF files.');
      return;
    }
    try {
      const loaded: PdfEntry[] = await Promise.all(
        valid.map(async (file) => {
          const bytes = await file.arrayBuffer();
          const doc = await PDFDocument.load(bytes);
          return {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            file,
            pageCount: doc.getPageCount(),
          };
        }),
      );
      if (mode === 'split') {
        const first = loaded[0];
        setPdfs([first]);
        setRangeInput(first.pageCount > 1 ? `1-${Math.min(2, first.pageCount)}` : '1');
      } else {
        setPdfs((prev) => [...prev, ...loaded]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF file. Encrypted PDFs are not supported.');
    }
  };

  const move = (idx: number, delta: number) => {
    setPdfs((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const runAction = async () => {
    if (pdfs.length === 0) return;
    setProcessing(true);
    setError(null);
    try {
      if (mode === 'merge') {
        const merged = await PDFDocument.create();
        for (const entry of pdfs) {
          const bytes = await entry.file.arrayBuffer();
          const src = await PDFDocument.load(bytes);
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach((p) => merged.addPage(p));
        }
        const outBytes = await merged.save();
        const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
        const name = outputName.trim().toLowerCase().endsWith('.pdf')
          ? outputName.trim()
          : `${outputName.trim() || 'merged-document'}.pdf`;
        downloadBlob(blob, name);
      } else {
        const entry = pdfs[0];
        const indices = parsePageRanges(rangeInput, entry.pageCount);
        if (indices.length === 0) {
          throw new Error(`Enter valid page numbers between 1 and ${entry.pageCount} (for example: 1-3, 5).`);
        }
        const bytes = await entry.file.arrayBuffer();
        const src = await PDFDocument.load(bytes);
        const extracted = await PDFDocument.create();
        const copied = await extracted.copyPages(src, indices);
        copied.forEach((p) => extracted.addPage(p));
        const outBytes = await extracted.save();
        const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
        downloadBlob(blob, `${replaceExtension(entry.file.name, '').replace(/\.$/, '')}-split.pdf`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF operation failed.');
    } finally {
      setProcessing(false);
    }
  };

  const totalPages = pdfs.reduce((acc, p) => acc + p.pageCount, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-[#EAECEF] rounded-lg w-fit">
        <button
          type="button"
          onClick={() => {
            setMode('merge');
            setError(null);
          }}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            mode === 'merge' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280] hover:text-[#111318]'
          }`}
        >
          Merge PDFs
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('split');
            setPdfs((prev) => prev.slice(0, 1));
            setError(null);
          }}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
            mode === 'split' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280] hover:text-[#111318]'
          }`}
        >
          Split / Extract Pages
        </button>
      </div>

      {pdfs.length === 0 ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          multiple={mode === 'merge'}
          label={mode === 'merge' ? 'Drop PDF files to merge' : 'Drop a PDF file to extract pages'}
          hint={
            mode === 'merge'
              ? 'Reorder documents after selecting to control the final sequence.'
              : 'Pick specific pages or ranges like 1-3, 5, 8-10.'
          }
          onFilesSelected={(files) => void addFiles(files)}
        />
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div className="divide-y divide-[#E4E7EC]">
            {pdfs.map((entry, idx) => (
              <div key={entry.id} className="py-3 flex items-center gap-4">
                <span className="text-xs font-mono tabular-nums text-[#6B7280] w-6">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#111318] truncate">{entry.file.name}</p>
                  <p className="text-xs font-mono tabular-nums text-[#6B7280]">
                    {entry.pageCount} {entry.pageCount === 1 ? 'page' : 'pages'} · {formatBytes(entry.file.size)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {mode === 'merge' && (
                    <>
                      <button
                        type="button"
                        aria-label="Move up"
                        disabled={idx === 0}
                        onClick={() => move(idx, -1)}
                        className="p-2 text-[#4B5563] hover:text-[#111318] disabled:opacity-30 rounded-lg hover:bg-[#F1F3F6]"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move down"
                        disabled={idx === pdfs.length - 1}
                        onClick={() => move(idx, 1)}
                        className="p-2 text-[#4B5563] hover:text-[#111318] disabled:opacity-30 rounded-lg hover:bg-[#F1F3F6]"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label="Remove PDF"
                    onClick={() => setPdfs((prev) => prev.filter((p) => p.id !== entry.id))}
                    className="p-2 text-[#4B5563] hover:text-[#B91C1C] rounded-lg hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {mode === 'merge' ? (
            <div className="flex flex-wrap items-end justify-between gap-4 pt-4 border-t border-[#E4E7EC]">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor="merge-out" className="block text-xs font-medium text-[#4B5563] mb-1.5">
                    Output Filename
                  </label>
                  <input
                    id="merge-out"
                    type="text"
                    value={outputName}
                    onChange={(e) => setOutputName(e.target.value)}
                    className="px-3 py-2 text-sm border border-[#E4E7EC] rounded-lg w-60"
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg cursor-pointer">
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add PDF
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) void addFiles(Array.from(e.target.files));
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={processing || pdfs.length < 2}
                onClick={runAction}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Merge {pdfs.length} PDFs ({totalPages} pages)
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-end justify-between gap-4 pt-4 border-t border-[#E4E7EC]">
              <div>
                <label htmlFor="split-range" className="block text-xs font-medium text-[#4B5563] mb-1.5">
                  Page Range (1 to {pdfs[0].pageCount})
                </label>
                <input
                  id="split-range"
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="e.g. 1-3, 5"
                  className="px-3 py-2 text-sm font-mono border border-[#E4E7EC] rounded-lg w-56"
                />
              </div>
              <button
                type="button"
                disabled={processing}
                onClick={runAction}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Extract Pages to PDF
              </button>
            </div>
          )}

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
