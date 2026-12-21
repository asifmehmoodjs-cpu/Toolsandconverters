import { useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { downloadBlob } from '../../lib/download';

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      current += '"';
      i += 1;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function CsvToJsonTool() {
  const [csv, setCsv] = useState('name,role,location\nAmina Tariq,Designer,Lahore\nDaniel Cho,Engineer,Seoul');
  const [copied, setCopied] = useState(false);

  const output = useMemo(() => {
    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return '[]';
    const headers = parseCsvLine(lines[0]);
    const rows = lines.slice(1).map((line) => {
      const vals = parseCsvLine(line);
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h || `column_${i + 1}`] = vals[i] ?? '';
      });
      return obj;
    });
    return JSON.stringify(rows, null, 2);
  }, [csv]);

  const copy = async () => {
    await navigator.clipboard.writeText(output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-2">
        <label htmlFor="csv-in" className="block text-sm font-medium text-[#111318]">
          CSV Input
        </label>
        <textarea
          id="csv-in"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={12}
          className="w-full p-3.5 text-sm font-mono bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg focus:bg-white"
        />
      </div>
      <div className="space-y-2 flex flex-col">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-[#111318]">JSON Output</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copy}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-[#374151] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-md"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => downloadBlob(new Blob([output], { type: 'application/json' }), 'converted.json')}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md"
            >
              <Download className="w-3.5 h-3.5" />
              Save JSON
            </button>
          </div>
        </div>
        <pre className="flex-1 p-3.5 text-xs font-mono bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg overflow-auto max-h-[300px] text-[#1F2937]">
          {output}
        </pre>
      </div>
    </div>
  );
}

export function JsonFormatterTool() {
  const [input, setInput] = useState('{"tool":"Filecraft","formats":["PDF","DOCX","PNG"]}');
  const [error, setError] = useState<string | null>(null);

  const format = (spaces: number) => {
    try {
      const parsed = JSON.parse(input);
      setInput(JSON.stringify(parsed, null, spaces));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON.');
    }
  };

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label htmlFor="json-in" className="text-sm font-medium text-[#111318]">
          JSON Payload
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => format(2)}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
          >
            Format (2 spaces)
          </button>
          <button
            type="button"
            onClick={() => format(0)}
            className="px-3.5 py-1.5 text-xs font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg"
          >
            Minify
          </button>
          <button
            type="button"
            onClick={() => downloadBlob(new Blob([input], { type: 'application/json' }), 'formatted.json')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#111318] border border-[#E4E7EC] rounded-lg hover:bg-[#F8F9FB]"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
        </div>
      </div>
      <textarea
        id="json-in"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={14}
        className="w-full p-4 text-sm font-mono bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg focus:bg-white"
      />
      {error && (
        <p role="alert" className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextToPdfTool() {
  const [title, setTitle] = useState('Document Title');
  const [body, setBody] = useState('');

  const exportPdf = () => {
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 52;
    const width = pdf.internal.pageSize.getWidth() - margin * 2;
    let y = margin;
    if (title.trim()) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.text(title.trim(), margin, y + 14);
      y += 40;
    }
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    const lines = pdf.splitTextToSize(body || ' ', width) as string[];
    const pageH = pdf.internal.pageSize.getHeight();
    for (const line of lines) {
      if (y > pageH - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(line, margin, y);
      y += 16;
    }
    const safeName = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'document';
    pdf.save(`${safeName}.pdf`);
  };

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-4">
      <div>
        <label htmlFor="txt-pdf-title" className="block text-xs font-medium text-[#4B5563] mb-1.5">
          Document Title
        </label>
        <input
          id="txt-pdf-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full px-3.5 py-2 text-sm border border-[#E4E7EC] rounded-lg"
        />
      </div>
      <div>
        <label htmlFor="txt-pdf-body" className="block text-xs font-medium text-[#4B5563] mb-1.5">
          Text Content
        </label>
        <textarea
          id="txt-pdf-body"
          rows={12}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Paste or type text to export as a clean PDF document…"
          className="w-full p-3.5 text-sm bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg focus:bg-white"
        />
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={exportPdf}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
        >
          <Download className="w-4 h-4" />
          Export PDF
        </button>
      </div>
    </div>
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function simpleMarkdownToHtml(md: string): string {
  return md
    .split(/\r?\n/)
    .map((line) => {
      const escaped = escapeHtml(line);
      if (escaped.startsWith('### ')) return `<h3>${escaped.slice(4)}</h3>`;
      if (escaped.startsWith('## ')) return `<h2>${escaped.slice(3)}</h2>`;
      if (escaped.startsWith('# ')) return `<h1>${escaped.slice(2)}</h1>`;
      if (escaped.startsWith('- ')) return `<li>${escaped.slice(2)}</li>`;
      if (!escaped.trim()) return '';
      return `<p>${escaped
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

export function MarkdownToHtmlTool() {
  const [markdown, setMarkdown] = useState('# Welcome\n\nConvert **Markdown** into clean *HTML*.\n\n- Fast\n- Local\n- Safe');
  const html = useMemo(() => simpleMarkdownToHtml(markdown), [markdown]);

  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-2">
        <label htmlFor="md-in" className="block text-sm font-medium text-[#111318]">
          Markdown
        </label>
        <textarea
          id="md-in"
          rows={12}
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          className="w-full p-3.5 text-sm font-mono bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg focus:bg-white"
        />
      </div>
      <div className="space-y-2 flex flex-col">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-[#111318]">HTML Output</span>
          <button
            type="button"
            onClick={() => downloadBlob(new Blob([html], { type: 'text/html' }), 'converted.html')}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md"
          >
            <Download className="w-3.5 h-3.5" />
            Save HTML
          </button>
        </div>
        <pre className="flex-1 p-3.5 text-xs font-mono bg-[#F8F9FB] border border-[#E4E7EC] rounded-lg overflow-auto max-h-[300px] text-[#1F2937]">
          {html}
        </pre>
      </div>
    </div>
  );
}

export function ExternalLinkTool({ url, title }: { url: string; title: string }) {
  const safeHref = url.startsWith('https://') ? url : '';
  return (
    <div className="bg-white border border-[#E4E7EC] rounded-xl p-8 text-center space-y-4">
      <h2 className="text-xl font-semibold text-[#111318]">{title}</h2>
      <p className="text-sm text-[#4B5563] max-w-md mx-auto">
        This tool links to an approved external resource configured from the Filecraft Admin panel.
      </p>
      {safeHref ? (
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
        >
          Open External Tool
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
        </a>
      ) : (
        <p className="text-sm text-[#B91C1C]">No valid HTTPS URL is configured for this tool.</p>
      )}
    </div>
  );
}
