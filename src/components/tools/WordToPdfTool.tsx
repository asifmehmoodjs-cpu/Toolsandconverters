import { useState } from 'react';
import { Download, Loader2, Trash2 } from 'lucide-react';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';
import { replaceExtension } from '../../lib/download';
import { formatBytes } from '../../types/tool';
import { FileDropzone } from '../FileDropzone';

interface Block {
  kind: 'h1' | 'h2' | 'h3' | 'p' | 'li';
  text: string;
}

function parseDocxHtmlToBlocks(html: string): Block[] {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const blocks: Block[] = [];

  const nodes = parsed.body.querySelectorAll('h1, h2, h3, h4, p, li, tr');
  nodes.forEach((node) => {
    const tag = node.tagName.toLowerCase();
    // Skip paragraphs inside list items to avoid duplicates
    if (tag === 'p' && node.parentElement?.tagName.toLowerCase() === 'li') return;

    let text = '';
    if (tag === 'tr') {
      const cells = Array.from(node.querySelectorAll('th, td')).map((c) => c.textContent?.trim() ?? '');
      text = cells.filter(Boolean).join('   |   ');
    } else {
      text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    }
    if (!text) return;

    if (tag === 'h1') blocks.push({ kind: 'h1', text });
    else if (tag === 'h2') blocks.push({ kind: 'h2', text });
    else if (tag === 'h3' || tag === 'h4') blocks.push({ kind: 'h3', text });
    else if (tag === 'li') blocks.push({ kind: 'li', text });
    else blocks.push({ kind: 'p', text });
  });

  return blocks;
}

export function WordToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [pageFormat, setPageFormat] = useState<'a4' | 'letter'>('a4');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith('.docx')) {
      setError('Please select a modern Word (.docx) document.');
      return;
    }
    setFile(picked);
    setBlocks([]);
    setError(null);
    setLoading(true);
    try {
      const buffer = await picked.arrayBuffer();
      const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
      const parsed = parseDocxHtmlToBlocks(result.value);
      setBlocks(parsed);
      if (parsed.length === 0) {
        setError('This document appears to have no readable text content.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse .docx file.');
    } finally {
      setLoading(false);
    }
  };

  const exportPdf = () => {
    if (!file || blocks.length === 0) return;
    const pdf = new jsPDF({
      unit: 'pt',
      format: pageFormat,
      orientation: 'portrait',
    });

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 52;
    const contentW = pageW - margin * 2;
    let y = margin;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageH - margin) {
        pdf.addPage();
        y = margin;
      }
    };

    for (const block of blocks) {
      if (block.kind === 'h1') {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(18);
        const lines = pdf.splitTextToSize(block.text, contentW) as string[];
        ensureSpace(lines.length * 22 + 12);
        pdf.setTextColor(17, 19, 24);
        pdf.text(lines, margin, y + 14);
        y += lines.length * 22 + 12;
      } else if (block.kind === 'h2') {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(14);
        const lines = pdf.splitTextToSize(block.text, contentW) as string[];
        ensureSpace(lines.length * 18 + 10);
        pdf.setTextColor(24, 28, 36);
        pdf.text(lines, margin, y + 12);
        y += lines.length * 18 + 10;
      } else if (block.kind === 'h3') {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(12);
        const lines = pdf.splitTextToSize(block.text, contentW) as string[];
        ensureSpace(lines.length * 16 + 8);
        pdf.setTextColor(31, 41, 55);
        pdf.text(lines, margin, y + 10);
        y += lines.length * 16 + 8;
      } else if (block.kind === 'li') {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(11);
        const lines = pdf.splitTextToSize(`•  ${block.text}`, contentW - 14) as string[];
        ensureSpace(lines.length * 15 + 5);
        pdf.setTextColor(38, 43, 52);
        pdf.text(lines, margin + 12, y + 10);
        y += lines.length * 15 + 5;
      } else {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(11);
        const lines = pdf.splitTextToSize(block.text, contentW) as string[];
        ensureSpace(lines.length * 15 + 8);
        pdf.setTextColor(38, 43, 52);
        pdf.text(lines, margin, y + 10);
        y += lines.length * 15 + 8;
      }
    }

    pdf.save(replaceExtension(file.name, 'pdf'));
  };

  return (
    <div className="space-y-6">
      {!file ? (
        <FileDropzone
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          label="Drop a Word (.docx) document"
          hint="Converts headings, paragraphs, lists, and tables into a clean vector-text PDF."
          onFilesSelected={handleFile}
        />
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
            <div className="min-w-0">
              <p className="font-medium text-[#111318] truncate">{file.name}</p>
              <p className="text-xs font-mono tabular-nums text-[#6B7280] mt-0.5">
                {formatBytes(file.size)} · {blocks.length} content blocks parsed
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setBlocks([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#4B5563] hover:text-[#B91C1C] border border-[#E4E7EC] rounded-lg"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Remove
            </button>
          </div>

          {loading && (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#4B5563]">
              <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
              Reading Word document structure…
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              {error}
            </p>
          )}

          {!loading && blocks.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#4B5563]">Page Size</span>
                  <div className="flex gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setPageFormat('a4')}
                      className={`px-3 py-1 text-xs font-medium rounded-md ${
                        pageFormat === 'a4' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
                      }`}
                    >
                      A4
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageFormat('letter')}
                      className={`px-3 py-1 text-xs font-medium rounded-md ${
                        pageFormat === 'letter' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
                      }`}
                    >
                      US Letter
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={exportPdf}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Export PDF
                </button>
              </div>

              <div className="border border-[#E4E7EC] rounded-lg bg-[#F8F9FB] max-h-96 overflow-y-auto p-6 space-y-3">
                {blocks.map((b, idx) => {
                  if (b.kind === 'h1') {
                    return <h3 key={idx} className="text-xl font-bold text-[#111318] pt-2">{b.text}</h3>;
                  }
                  if (b.kind === 'h2') {
                    return <h4 key={idx} className="text-lg font-semibold text-[#111318] pt-1">{b.text}</h4>;
                  }
                  if (b.kind === 'h3') {
                    return <h5 key={idx} className="text-base font-semibold text-[#1F2937]">{b.text}</h5>;
                  }
                  if (b.kind === 'li') {
                    return <p key={idx} className="text-sm text-[#374151] pl-4">• {b.text}</p>;
                  }
                  return <p key={idx} className="text-sm text-[#374151] leading-relaxed">{b.text}</p>;
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
