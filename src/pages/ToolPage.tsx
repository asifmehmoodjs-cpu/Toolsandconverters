import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ToolIcon } from '../components/ToolIcon';
import { PdfToJpgTool } from '../components/tools/PdfToJpgTool';
import { JpgToPdfTool } from '../components/tools/JpgToPdfTool';
import { PdfToWordTool } from '../components/tools/PdfToWordTool';
import { WordToPdfTool } from '../components/tools/WordToPdfTool';
import { ImageCompressorTool } from '../components/tools/ImageCompressorTool';
import { BackgroundRemoverTool } from '../components/tools/BackgroundRemoverTool';
import { PdfMergeSplitTool } from '../components/tools/PdfMergeSplitTool';
import {
  CsvToJsonTool,
  ExternalLinkTool,
  JsonFormatterTool,
  MarkdownToHtmlTool,
  TextToPdfTool,
} from '../components/tools/UtilityTools';
import type { ToolCategory, ToolItem } from '../types/tool';

interface ToolPageProps {
  tool: ToolItem | undefined;
  allTools: ToolItem[];
  loading: boolean;
  onNavigateHome: (category?: ToolCategory | 'All') => void;
  onOpenTool: (slug: string) => void;
}

export function ToolPage({
  tool,
  allTools,
  loading,
  onNavigateHome,
  onOpenTool,
}: ToolPageProps) {
  if (loading && !tool) {
    return (
      <main className="max-w-5xl mx-auto px-5 sm:px-8 py-16">
        <div className="h-8 w-64 bg-[#EAECEF] rounded animate-pulse mb-4" />
        <div className="h-64 bg-white border border-[#E4E7EC] rounded-xl animate-pulse" />
      </main>
    );
  }

  if (!tool) {
    return (
      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-24 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-[#111318]">Tool not found</h1>
        <p className="text-sm text-[#4B5563]">
          This tool page does not exist or has been unpublished by an administrator.
        </p>
        <button
          type="button"
          onClick={() => onNavigateHome('All')}
          className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to All Tools
        </button>
      </main>
    );
  }

  const relatedTools = allTools
    .filter((t) => t.slug !== tool.slug)
    .sort((a, b) => (a.category === tool.category ? -1 : b.category === tool.category ? 1 : a.order - b.order))
    .slice(0, 3);

  const renderWorkbench = () => {
    switch (tool.engine) {
      case 'pdf-to-jpg':
        return <PdfToJpgTool defaultFormat={tool.targetFormat} defaultQuality={tool.defaultQuality} />;
      case 'jpg-to-pdf':
        return <JpgToPdfTool />;
      case 'pdf-to-word':
        return <PdfToWordTool />;
      case 'word-to-pdf':
        return <WordToPdfTool />;
      case 'image-compressor':
        return (
          <ImageCompressorTool
            mode="compress"
            defaultFormat={tool.targetFormat}
            defaultQuality={tool.defaultQuality}
          />
        );
      case 'image-converter':
        return (
          <ImageCompressorTool
            mode="convert"
            defaultFormat={tool.targetFormat}
            defaultQuality={tool.defaultQuality}
          />
        );
      case 'background-remover':
        return <BackgroundRemoverTool />;
      case 'pdf-merge-split':
        return <PdfMergeSplitTool />;
      case 'csv-to-json':
        return <CsvToJsonTool />;
      case 'json-formatter':
        return <JsonFormatterTool />;
      case 'text-to-pdf':
        return <TextToPdfTool />;
      case 'markdown-to-html':
        return <MarkdownToHtmlTool />;
      case 'external-link':
        return <ExternalLinkTool url={tool.externalUrl} title={tool.title} />;
      default:
        return <ImageCompressorTool mode="convert" />;
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-5 sm:px-8 pt-8 pb-20 space-y-12">
      <div className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
          <button
            type="button"
            onClick={() => onNavigateHome('All')}
            className="hover:text-[#111318] transition-colors inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            All Tools
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            onClick={() => onNavigateHome(tool.category)}
            className="hover:text-[#111318] transition-colors"
          >
            {tool.category}
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-[#111318] font-medium">{tool.title}</span>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-white border border-[#E4E7EC] text-[#1D4ED8] flex items-center justify-center shrink-0">
            <ToolIcon name={tool.icon} className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#111318]">
                {tool.title}
              </h1>
              <span className="text-xs font-mono text-[#6B7280]">
                {tool.inputFormat} → {tool.outputFormat}
              </span>
            </div>
            <p className="text-[15px] text-[#4B5563] leading-relaxed">
              {tool.longDescription || tool.shortDescription}
            </p>
          </div>
        </div>
      </div>

      <section aria-label={`${tool.title} workspace`}>{renderWorkbench()}</section>

      {tool.engine !== 'external-link' && (
        <section className="pt-8 border-t border-[#E4E7EC] grid grid-cols-1 sm:grid-cols-3 gap-8">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#111318]">01. Add your file</h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Select or drag in a supported file ({tool.inputFormat}). Everything runs right in this tab.
            </p>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#111318]">02. Adjust options</h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Fine-tune format, quality, page layout, or cleanup controls until the preview looks right.
            </p>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#111318]">03. Download result</h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Export your converted {tool.outputFormat} output instantly with zero third-party uploads.
            </p>
          </div>
        </section>
      )}

      {relatedTools.length > 0 && (
        <section className="pt-8 border-t border-[#E4E7EC] space-y-5">
          <h2 className="font-display text-xl font-semibold text-[#111318]">More tools</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {relatedTools.map((rel) => (
              <a
                key={rel.id}
                href={`#/tools/${rel.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTool(rel.slug);
                }}
                className="group bg-white border border-[#E4E7EC] hover:border-[#1D4ED8]/60 rounded-xl p-5 flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[#111318] group-hover:text-[#1D4ED8] transition-colors">
                      <ToolIcon name={rel.icon} className="w-4 h-4" />
                    </span>
                    <span className="text-[11px] font-mono text-[#6B7280]">
                      {rel.inputFormat} → {rel.outputFormat}
                    </span>
                  </div>
                  <p className="font-display text-base font-semibold text-[#111318] group-hover:text-[#1D4ED8]">
                    {rel.title}
                  </p>
                  <p className="text-xs text-[#6B7280] mt-1 line-clamp-2">{rel.shortDescription}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#111318] group-hover:text-[#1D4ED8] mt-4">
                  Open
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
