import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Brush, Download, Eraser, Pipette, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { downloadBlob, replaceExtension } from '../../lib/download';
import { formatBytes } from '../../types/tool';
import { FileDropzone } from '../FileDropzone';

type BrushMode = 'eyedropper' | 'erase' | 'restore';
type BgPreset = 'transparent' | 'white' | 'black' | 'custom';

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export function BackgroundRemoverTool() {
  const [file, setFile] = useState<File | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [tolerance, setTolerance] = useState(38);
  const [feather, setFeather] = useState(14);
  const [contiguous, setContiguous] = useState(true);
  const [brushMode, setBrushMode] = useState<BrushMode>('eyedropper');
  const [brushSize, setBrushSize] = useState(26);
  const [bgPreset, setBgPreset] = useState<BgPreset>('transparent');
  const [customBg, setCustomBg] = useState('#1D4ED8');
  const [canUndo, setCanUndo] = useState(false);
  const [sampledRgb, setSampledRgb] = useState<[number, number, number] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const originalDataRef = useRef<ImageData | null>(null);
  const alphaMaskRef = useRef<Uint8ClampedArray | null>(null);
  const historyRef = useRef<Uint8ClampedArray[]>([]);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  const renderPreview = useCallback(() => {
    const canvas = displayCanvasRef.current;
    const orig = originalDataRef.current;
    const mask = alphaMaskRef.current;
    if (!canvas || !orig || !mask) return;

    canvas.width = orig.width;
    canvas.height = orig.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const out = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
    for (let i = 0; i < mask.length; i += 1) {
      out.data[i * 4 + 3] = Math.round((orig.data[i * 4 + 3] * mask[i]) / 255);
    }
    ctx.putImageData(out, 0, 0);
  }, []);

  const pushHistory = () => {
    if (!alphaMaskRef.current) return;
    historyRef.current.push(new Uint8ClampedArray(alphaMaskRef.current));
    if (historyRef.current.length > 12) {
      historyRef.current.shift();
    }
    setCanUndo(historyRef.current.length > 0);
  };

  const applyColorRemoval = useCallback(
    (seedX: number, seedY: number, targetRgb: [number, number, number], resetMaskFirst: boolean) => {
      const orig = originalDataRef.current;
      if (!orig) return;
      const { width, height, data } = orig;
      if (!alphaMaskRef.current || resetMaskFirst) {
        alphaMaskRef.current = new Uint8ClampedArray(width * height).fill(255);
      }
      const mask = alphaMaskRef.current;
      const tol = tolerance * 2.2;
      const soft = Math.max(1, feather * 2);

      const getAlphaForPixel = (idx: number): number => {
        const o = idx * 4;
        const dist = colorDistance(data[o], data[o + 1], data[o + 2], targetRgb[0], targetRgb[1], targetRgb[2]);
        if (dist <= tol) return 0;
        if (dist <= tol + soft) {
          return Math.round(((dist - tol) / soft) * 255);
        }
        return 255;
      };

      if (contiguous) {
        const visited = new Uint8Array(width * height);
        const queue = new Int32Array(width * height);
        let head = 0;
        let tail = 0;
        const startIdx = seedY * width + seedX;
        queue[tail++] = startIdx;
        visited[startIdx] = 1;

        while (head < tail) {
          const cur = queue[head++];
          const newAlpha = getAlphaForPixel(cur);
          if (newAlpha < 255) {
            mask[cur] = Math.min(mask[cur], newAlpha);
            if (newAlpha <= 200) {
              const cx = cur % width;
              const cy = (cur - cx) / width;
              if (cx > 0 && !visited[cur - 1]) {
                visited[cur - 1] = 1;
                queue[tail++] = cur - 1;
              }
              if (cx < width - 1 && !visited[cur + 1]) {
                visited[cur + 1] = 1;
                queue[tail++] = cur + 1;
              }
              if (cy > 0 && !visited[cur - width]) {
                visited[cur - width] = 1;
                queue[tail++] = cur - width;
              }
              if (cy < height - 1 && !visited[cur + width]) {
                visited[cur + width] = 1;
                queue[tail++] = cur + width;
              }
            }
          }
        }
      } else {
        for (let i = 0; i < width * height; i += 1) {
          const newAlpha = getAlphaForPixel(i);
          if (newAlpha < 255) {
            mask[i] = Math.min(mask[i], newAlpha);
          }
        }
      }

      renderPreview();
    },
    [contiguous, feather, renderPreview, tolerance],
  );

  const runAutoRemoveFromCorners = useCallback(() => {
    const orig = originalDataRef.current;
    if (!orig) return;
    pushHistory();
    const { width, height, data } = orig;
    const corners: [number, number][] = [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1],
    ];
    alphaMaskRef.current = new Uint8ClampedArray(width * height).fill(255);
    const [r0, g0, b0] = [data[0], data[1], data[2]];
    setSampledRgb([r0, g0, b0]);

    for (const [cx, cy] of corners) {
      const o = (cy * width + cx) * 4;
      applyColorRemoval(cx, cy, [data[o], data[o + 1], data[o + 2]], false);
    }
  }, [applyColorRemoval]);

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    if (!picked.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, or WebP image.');
      return;
    }
    setError(null);
    try {
      const bitmap = await createImageBitmap(picked);
      // Cap working resolution to 1600px max edge for snappy client-side editing
      const maxEdge = 1600;
      const scale = Math.max(bitmap.width, bitmap.height) > maxEdge
        ? maxEdge / Math.max(bitmap.width, bitmap.height)
        : 1;
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));

      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(bitmap, 0, 0, w, h);

      originalDataRef.current = ctx.getImageData(0, 0, w, h);
      alphaMaskRef.current = new Uint8ClampedArray(w * h).fill(255);
      historyRef.current = [];
      setCanUndo(false);
      setNaturalSize({ w, h });
      setFile(picked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load image.');
    }
  };

  // Run initial corner removal after canvas mounts with the new file
  useEffect(() => {
    if (file && originalDataRef.current) {
      runAutoRemoveFromCorners();
    }
  }, [file]);

  const getCanvasCoords = (e: MouseEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height)));
    return { x, y };
  };

  const paintBrush = (cx: number, cy: number, restore: boolean) => {
    const orig = originalDataRef.current;
    const mask = alphaMaskRef.current;
    if (!orig || !mask) return;
    const { width, height } = orig;
    const radius = Math.max(2, Math.round((brushSize / 400) * Math.max(width, height)));
    const r2 = radius * radius;
    const yMin = Math.max(0, cy - radius);
    const yMax = Math.min(height - 1, cy + radius);
    const xMin = Math.max(0, cx - radius);
    const xMax = Math.min(width - 1, cx + radius);

    for (let y = yMin; y <= yMax; y += 1) {
      const dy = y - cy;
      for (let x = xMin; x <= xMax; x += 1) {
        const dx = x - cx;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) {
          const idx = y * width + x;
          mask[idx] = restore ? 255 : 0;
        }
      }
    }
    renderPreview();
  };

  const handleMouseDown = (e: MouseEvent<HTMLCanvasElement>) => {
    const pt = getCanvasCoords(e);
    const orig = originalDataRef.current;
    if (!pt || !orig) return;

    if (brushMode === 'eyedropper') {
      pushHistory();
      const o = (pt.y * orig.width + pt.x) * 4;
      const rgb: [number, number, number] = [orig.data[o], orig.data[o + 1], orig.data[o + 2]];
      setSampledRgb(rgb);
      applyColorRemoval(pt.x, pt.y, rgb, false);
    } else {
      pushHistory();
      isDrawingRef.current = true;
      paintBrush(pt.x, pt.y, brushMode === 'restore');
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || brushMode === 'eyedropper') return;
    const pt = getCanvasCoords(e);
    if (!pt) return;
    paintBrush(pt.x, pt.y, brushMode === 'restore');
  };

  const handleMouseUp = () => {
    isDrawingRef.current = false;
  };

  const handleUndo = () => {
    const prev = historyRef.current.pop();
    if (!prev) return;
    alphaMaskRef.current = prev;
    setCanUndo(historyRef.current.length > 0);
    renderPreview();
  };

  const handleReset = () => {
    const orig = originalDataRef.current;
    if (!orig) return;
    pushHistory();
    alphaMaskRef.current = new Uint8ClampedArray(orig.width * orig.height).fill(255);
    renderPreview();
  };

  const handleExport = () => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !file) return;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    if (bgPreset === 'white') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    } else if (bgPreset === 'black') {
      ctx.fillStyle = '#111318';
      ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    } else if (bgPreset === 'custom') {
      ctx.fillStyle = customBg;
      ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    }

    ctx.drawImage(canvas, 0, 0);
    exportCanvas.toBlob(
      (blob) => {
        if (blob) {
          downloadBlob(blob, `${replaceExtension(file.name, '').replace(/\.$/, '')}-cutout.png`);
        }
      },
      'image/png',
    );
  };

  const previewBgStyle =
    bgPreset === 'white'
      ? { backgroundColor: '#FFFFFF' }
      : bgPreset === 'black'
      ? { backgroundColor: '#111318' }
      : bgPreset === 'custom'
      ? { backgroundColor: customBg }
      : undefined;

  return (
    <div className="space-y-6">
      {!file ? (
        <FileDropzone
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          label="Drop an image to remove its background"
          hint="Auto-removes uniform backgrounds from corners, plus click-to-erase and touch-up brushes."
          onFilesSelected={(files) => void handleFile(files)}
        />
      ) : (
        <div className="bg-white border border-[#E4E7EC] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E4E7EC]">
            <div className="min-w-0">
              <p className="font-medium text-[#111318] truncate">{file.name}</p>
              <p className="text-xs font-mono tabular-nums text-[#6B7280] mt-0.5">
                {naturalSize ? `${naturalSize.w}×${naturalSize.h}` : ''} · {formatBytes(file.size)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#374151] border border-[#E4E7EC] rounded-lg hover:bg-[#F8F9FB] disabled:opacity-40"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
                Undo
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#374151] border border-[#E4E7EC] rounded-lg hover:bg-[#F8F9FB]"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  originalDataRef.current = null;
                  alphaMaskRef.current = null;
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-[#4B5563] hover:text-[#B91C1C] border border-[#E4E7EC] rounded-lg"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Change Image
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              <div
                className={`rounded-xl border border-[#E4E7EC] overflow-hidden flex items-center justify-center p-4 min-h-[340px] ${
                  bgPreset === 'transparent' ? 'checkerboard-bg' : ''
                }`}
                style={previewBgStyle}
              >
                <canvas
                  ref={displayCanvasRef}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  className={`max-w-full max-h-[500px] h-auto w-auto select-none ${
                    brushMode === 'eyedropper' ? 'cursor-crosshair' : 'cursor-cell'
                  }`}
                />
              </div>
              <p className="text-xs text-[#6B7280] mt-2">
                {brushMode === 'eyedropper'
                  ? 'Click any background color in the image to erase matching regions.'
                  : brushMode === 'erase'
                  ? 'Drag over areas on the image to erase pixels manually.'
                  : 'Drag over erased areas to restore original pixels.'}
              </p>
            </div>

            <div className="lg:col-span-4 space-y-5">
              <div>
                <label className="block text-xs font-medium text-[#4B5563] mb-2">Active Tool</label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setBrushMode('eyedropper')}
                    className={`flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-md ${
                      brushMode === 'eyedropper' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
                    }`}
                  >
                    <Pipette className="w-3.5 h-3.5" aria-hidden="true" />
                    Pick
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrushMode('erase')}
                    className={`flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-md ${
                      brushMode === 'erase' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
                    }`}
                  >
                    <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                    Erase
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrushMode('restore')}
                    className={`flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-md ${
                      brushMode === 'restore' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
                    }`}
                  >
                    <Brush className="w-3.5 h-3.5" aria-hidden="true" />
                    Restore
                  </button>
                </div>
              </div>

              {brushMode === 'eyedropper' ? (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="bg-tol" className="flex justify-between text-xs font-medium text-[#4B5563] mb-1.5">
                      <span>Color Tolerance</span>
                      <span className="font-mono tabular-nums text-[#111318]">{tolerance}</span>
                    </label>
                    <input
                      id="bg-tol"
                      type="range"
                      min={5}
                      max={100}
                      value={tolerance}
                      onChange={(e) => setTolerance(Number(e.target.value))}
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label htmlFor="bg-feather" className="flex justify-between text-xs font-medium text-[#4B5563] mb-1.5">
                      <span>Edge Feathering</span>
                      <span className="font-mono tabular-nums text-[#111318]">{feather}</span>
                    </label>
                    <input
                      id="bg-feather"
                      type="range"
                      min={0}
                      max={40}
                      value={feather}
                      onChange={(e) => setFeather(Number(e.target.value))}
                      className="w-full accent-[#1D4ED8]"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={contiguous}
                      onChange={(e) => setContiguous(e.target.checked)}
                      className="rounded accent-[#1D4ED8]"
                    />
                    Connected regions only
                  </label>
                  <button
                    type="button"
                    onClick={runAutoRemoveFromCorners}
                    className="w-full px-4 py-2 text-sm font-medium text-[#111318] bg-[#F1F3F6] hover:bg-[#E4E7EC] rounded-lg transition-colors"
                  >
                    Re-run Auto Background Cut
                  </button>
                  {sampledRgb && (
                    <div className="flex items-center gap-2 text-xs font-mono text-[#6B7280]">
                      <span
                        className="w-4 h-4 rounded border border-[#E4E7EC]"
                        style={{ backgroundColor: `rgb(${sampledRgb[0]}, ${sampledRgb[1]}, ${sampledRgb[2]})` }}
                      />
                      Sampled RGB({sampledRgb[0]}, {sampledRgb[1]}, {sampledRgb[2]})
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label htmlFor="bg-brush" className="flex justify-between text-xs font-medium text-[#4B5563] mb-1.5">
                    <span>Brush Size</span>
                    <span className="font-mono tabular-nums text-[#111318]">{brushSize} px</span>
                  </label>
                  <input
                    id="bg-brush"
                    type="range"
                    min={4}
                    max={80}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full accent-[#1D4ED8]"
                  />
                </div>
              )}

              <div className="pt-4 border-t border-[#E4E7EC] space-y-3">
                <label className="block text-xs font-medium text-[#4B5563]">Export Background</label>
                <div className="grid grid-cols-4 gap-1 p-1 bg-[#F1F3F6] rounded-lg">
                  {(['transparent', 'white', 'black', 'custom'] as BgPreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBgPreset(preset)}
                      className={`py-1.5 text-xs font-medium rounded-md capitalize ${
                        bgPreset === preset ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
                      }`}
                    >
                      {preset === 'transparent' ? 'None' : preset}
                    </button>
                  ))}
                </div>
                {bgPreset === 'custom' && (
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={customBg}
                      onChange={(e) => setCustomBg(e.target.value)}
                      className="h-9 w-12 rounded border border-[#E4E7EC] bg-white cursor-pointer"
                    />
                    <span className="text-xs font-mono text-[#6B7280]">{customBg.toUpperCase()}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleExport}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download PNG
                </button>
              </div>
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
