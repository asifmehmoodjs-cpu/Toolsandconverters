import { useState } from 'react';
import { Download, Loader2, Trash2 } from 'lucide-react';
import { Document, HeadingLevel, Packer, PageBreak, Paragraph, TextRun } from 'docx';
import { pdfjsLib } from '../../lib/pdfWorker';
import { downloadBlob, replaceExtension } from '../../lib/download';
import { formatBytes } from '../../types/tool';
import { FileDropzone } from '../FileDropzone';

interface ExtractedPage {
  pageNumber: number;
  lines: string[];
}

export function PdfToWordTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<ExtractedPage[]>([]);
  const [preserveBreaks, setPreserveBreaks] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    if (!picked.type.includes('pdf') && !picked.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a PDF document.');
      return;
    }
    setFile(picked);
    setPages([]);
    setError(null);
    setExtracting(true);

    try {
      const arrayBuffer = await picked.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const extracted: ExtractedPage[] = [];

      for (let i = 1; i <= pdf.numPages; i += 1) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();

        // Group text items by vertical Y coordinate to preserve lines
        const rows = new Map<number, { x: number; text: string }[]>();
        for (const item of content.items) {
          if (!('str' in item) || !item.str.trim()) continue;
          const y = Math.round(item.transform[5] / 4) * 4;
          const x = item.transform[4];
          const bucket = rows.get(y) ?? [];
          bucket.push({ x, text: item.str });
          rows.set(y, bucket);
        }

        const sortedLines = Array.from(rows.entries())
          .sort((a, b) => b[0] - a[0])
          .map(([, items]) =>
            items
              .sort((a, b) => a.x - b.x)
              .map((it) => it.text)
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim(),
          )
          .filter(Boolean);

        extracted.push({ pageNumber: i, lines: sortedLines });
      }

      setPages(extracted);
      const totalLines = extracted.reduce((acc, p) => acc + p.lines.length, 0);
      if (totalLines === 0) {
        setError('No selectable text was found in this PDF. Scanned image-only PDFs require OCR before exporting to Word.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract text from this PDF.');
    } finally {
      setExtracting(false);
    }
  };

  const downloadDocx = async () => {
    if (!file || pages.length === 0) return;
    const children: Paragraph[] = [];

    pages.forEach((page, pIdx) => {
      if (pIdx > 0 && preserveBreaks) {
        children.push(new Paragraph({ children: [new PageBreak()] }));
      }
      if (pages.length > 1) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            spacing: { after: 140 },
            children: [new TextRun({ text: `Page ${page.pageNumber}`, color: '6B7280', size: 20 })],
          }),
        );
      }
      if (page.lines.length === 0) {
        children.push(new Paragraph({ text: '' }));
      } else {
        for (const line of page.lines) {
          children.push(
            new Paragraph({
              spacing: { after: 100 },
              children: [new TextRun({ text: line, font: 'Calibri', size: 22 })],
            }),
          );
        }
      }
    });

    const doc = new Document({
      sections: [{ properties: {}, children }],
    });

    const blob = await Packer.toBlob(doc);
    downloadBlob(blob, replaceExtension(file.name, 'docx'));
  };

  const totalWords = pages.reduce(
    (sum, p) => sum + p.lines.join(' ').split(/\s+/).filter(Boolean).length,
    0,
  );

  return (
    <div className="space-y-6">
      {!file ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          label="Drop a PDF document to extract to Word"
          hint="Generates an editable .docx file with structured text and page breaks."
          onFilesSelected={handleFile}
        />
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
            <div className="min-w-0">
              <p className="font-medium text-[#111318] truncate">{file.name}</p>
              <p className="text-xs font-mono tabular-nums text-[#6B7280] mt-0.5">
                {formatBytes(file.size)} · {pages.length} pages · {totalWords.toLocaleString()} words extracted
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#4B5563] hover:text-[#B91C1C] border border-[#E4E7EC] rounded-lg"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Remove
            </button>
          </div>

          {extracting && (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#4B5563]">
              <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
              Extracting selectable text from PDF pages…
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              {error}
            </p>
          )}

          {!extracting && pages.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveBreaks}
                    onChange={(e) => setPreserveBreaks(e.target.checked)}
                    className="rounded accent-[#1D4ED8]"
                  />
                  Insert Word page breaks between PDF pages
                </label>

                <button
                  type="button"
                  onClick={downloadDocx}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download .docx
                </button>
              </div>

              <div className="border border-[#E4E7EC] rounded-lg bg-[#F8F9FB] max-h-96 overflow-y-auto p-5 space-y-5">
                {pages.map((p) => (
                  <div key={p.pageNumber}>
                    <p className="text-xs font-mono text-[#6B7280] mb-2">Page {p.pageNumber}</p>
                    <div className="space-y-1.5 text-sm text-[#1F2937] leading-relaxed">
                      {p.lines.length > 0 ? (
                        p.lines.map((line, i) => <p key={i}>{line}</p>)
                      ) : (
                        <p className="italic text-[#6B7280]">No selectable text on this page.</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
