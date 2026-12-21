import {
  Braces,
  Code2,
  Eraser,
  ExternalLink,
  FileImage,
  FilePlus2,
  FileText,
  FileType2,
  Image,
  Layers,
  Minimize2,
  RefreshCw,
  Scissors,
  Table2,
  Wrench,
} from 'lucide-react';
import type { ToolIconName } from '../types/tool';

const ICON_MAP: Record<ToolIconName, typeof FileText> = {
  FileImage,
  Image,
  FileText,
  FileType2,
  Minimize2,
  Eraser,
  RefreshCw,
  Layers,
  Braces,
  Table2,
  Code2,
  FilePlus2,
  ExternalLink,
  Scissors,
  Wrench,
};

export function ToolIcon({
  name,
  className = 'w-5 h-5',
  strokeWidth = 1.75,
}: {
  name: ToolIconName;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon = ICON_MAP[name] ?? Wrench;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}
