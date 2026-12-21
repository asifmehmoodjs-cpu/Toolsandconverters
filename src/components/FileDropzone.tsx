import { useRef, useState, type DragEvent } from 'react';
import { Upload } from 'lucide-react';

interface FileDropzoneProps {
  accept: string;
  multiple?: boolean;
  label: string;
  hint: string;
  disabled?: boolean;
  onFilesSelected: (files: File[]) => void;
}

export function FileDropzone({
  accept,
  multiple = false,
  label,
  hint,
  disabled = false,
  onFilesSelected,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onFilesSelected(Array.from(fileList));
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!disabled) {
      handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      onClick={() => !disabled && inputRef.current?.click()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`group rounded-xl border border-dashed px-6 py-12 text-center transition-colors ${
        disabled
          ? 'bg-[#F1F3F6] border-[#D0D5DD] opacity-60 cursor-not-allowed'
          : isDragging
          ? 'bg-[#EFF6FF] border-[#1D4ED8] cursor-pointer'
          : 'bg-[#F8F9FB] border-[#CBD2DC] hover:border-[#1D4ED8] hover:bg-[#F3F6FC] cursor-pointer'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
      />
      <div
        className={`w-11 h-11 mx-auto mb-4 rounded-lg border flex items-center justify-center transition-colors ${
          isDragging
            ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
            : 'bg-white border-[#E4E7EC] text-[#111318] group-hover:border-[#1D4ED8]/40 group-hover:text-[#1D4ED8]'
        }`}
      >
        <Upload className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p className="text-base font-semibold text-[#111318] mb-1">{label}</p>
      <p className="text-sm text-[#6B7280]">{hint}</p>
      <span className="mt-5 inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] group-hover:bg-[#1E40AF] rounded-lg transition-colors">
        Choose {multiple ? 'Files' : 'File'}
      </span>
    </div>
  );
}
