import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Palette,
  Plus,
  Trash2,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import { LESSON_POSTER_TEMPLATE_SVG } from '../data/seedData';
import { Classroom, LayeredGraphic, Student } from '../types';

interface LayerStudioViewProps {
  classroom: Classroom;
  students: Student[];
  graphics: LayeredGraphic[];
  onAddGraphic: (data: Omit<LayeredGraphic, 'id' | 'createdAt'>) => string;
  onUpdateGraphic: (id: string, patch: Partial<Omit<LayeredGraphic, 'id'>>) => void;
  onDeleteGraphic: (id: string) => void;
}

interface ParsedLayer {
  index: number;
  id: string;
  name: string;
  visible: boolean;
  primaryColor: string;
  textCount: number;
}

interface ParsedTextNode {
  index: number;
  layerName: string;
  text: string;
}

function sanitizeSvg(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
}

function buildDynamicSeatingSvg(classroom: Classroom, students: Student[]): string {
  const rows = [1, 2, 3];
  const cols = [1, 2, 3];
  const deskWidth = 200;
  const deskHeight = 76;
  const startX = 72;
  const gapX = 28;
  const startY = 170;
  const gapY = 26;

  const deskLayers = rows
    .map((r) => {
      const desksInRow = cols
        .map((c) => {
          const x = startX + (c - 1) * (deskWidth + gapX);
          const y = startY + (r - 1) * (deskHeight + gapY);
          const seated = students.filter((s) => s.seatRow === r && s.seatCol === c);
          const namesText =
            seated.length > 0
              ? seated.map((s) => s.fullName.split(' ')[0]).join(' · ')
              : 'Bo‘sh parta';
          return `<rect x="${x}" y="${y}" width="${deskWidth}" height="${deskHeight}" rx="8" fill="#F1F5F9" stroke="#94A3B8" stroke-width="1.5" />
    <text x="${x + deskWidth / 2}" y="${y + 30}" text-anchor="middle" fill="#0F172A" font-size="13" font-family="Plus Jakarta Sans, sans-serif" font-weight="600">${r}-qator, ${c}-parta</text>
    <text x="${x + deskWidth / 2}" y="${y + 52}" text-anchor="middle" fill="#475569" font-size="12" font-family="Plus Jakarta Sans, sans-serif">${namesText}</text>`;
        })
        .join('\n    ');

      return `<g id="layer-qator-${r}" data-name="${r}-Qator Partalar">\n    ${desksInRow}\n  </g>`;
    })
    .join('\n  ');

  return sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 540" width="800" height="540">
  <g id="layer-xona-foni" data-name="Xona Foni va Chegara">
    <rect x="0" y="0" width="800" height="540" rx="16" fill="#F8FAFC" />
    <rect x="24" y="24" width="752" height="492" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2" />
  </g>
  <g id="layer-doska" data-name="Doska va Sinf Sarlavhasi">
    <rect x="200" y="48" width="400" height="36" rx="8" fill="#1E293B" />
    <text x="400" y="71" text-anchor="middle" fill="#F8FAFC" font-size="14" font-family="Plus Jakarta Sans, sans-serif" font-weight="600">${classroom.name} · ${classroom.roomNumber} · Doska</text>
    <text x="400" y="114" text-anchor="middle" fill="#475569" font-size="12" font-family="Plus Jakarta Sans, sans-serif">Sinf rahbari: ${classroom.curator} · Jami ${students.length} nafar o‘quvchi</text>
  </g>
  ${deskLayers}
  <g id="layer-izoh" data-name="Pastki Eslatma">
    <text x="400" y="488" text-anchor="middle" fill="#64748B" font-size="12" font-family="Plus Jakarta Sans, sans-serif">${classroom.academicYear} o‘quv yili · Partalar joylashuv xaritasi</text>
  </g>
</svg>`);
}

function parseSvgStructure(svgString: string): {
  layers: ParsedLayer[];
  texts: ParsedTextNode[];
} {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return { layers: [], texts: [] };

    const topGroups = Array.from(svgEl.children).filter(
      (el) => el.tagName.toLowerCase() === 'g'
    );

    const layers: ParsedLayer[] = topGroups.map((g, idx) => {
      const styleAttr = g.getAttribute('style') ?? '';
      const displayAttr = g.getAttribute('display') ?? '';
      const visible =
        !styleAttr.includes('display: none') &&
        !styleAttr.includes('display:none') &&
        displayAttr !== 'none';

      const shapeWithFill = g.querySelector('[fill]:not(text)');
      const rawFill = shapeWithFill?.getAttribute('fill') ?? g.getAttribute('fill') ?? '#1D4ED8';
      const primaryColor = /^#[0-9a-fA-F]{6}$/.test(rawFill) ? rawFill : '#1D4ED8';

      const label =
        g.getAttribute('data-name') ||
        g.getAttribute('aria-label') ||
        g.getAttribute('id') ||
        `Qatlam ${idx + 1}`;

      return {
        index: idx,
        id: g.getAttribute('id') || `layer-${idx}`,
        name: label,
        visible,
        primaryColor,
        textCount: g.querySelectorAll('text').length,
      };
    });

    const allTexts = Array.from(svgEl.querySelectorAll('text'));
    const texts: ParsedTextNode[] = allTexts.map((t, index) => {
      const parentGroup = t.closest('g');
      const layerName =
        parentGroup?.getAttribute('data-name') ||
        parentGroup?.getAttribute('id') ||
        'Umumiy matn';
      return {
        index,
        layerName,
        text: t.textContent ?? '',
      };
    });

    return { layers, texts };
  } catch {
    return { layers: [], texts: [] };
  }
}

function mutateSvgDocument(
  svgString: string,
  mutator: (svgEl: SVGSVGElement) => void
): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return svgString;
  mutator(svgEl as unknown as SVGSVGElement);
  const serialized = new XMLSerializer().serializeToString(svgEl);
  return sanitizeSvg(serialized);
}

export function LayerStudioView({
  classroom,
  students,
  graphics,
  onAddGraphic,
  onUpdateGraphic,
  onDeleteGraphic,
}: LayerStudioViewProps) {
  const [selectedId, setSelectedId] = useState<string>(graphics[0]?.id ?? '');
  const [prompt, setPrompt] = useState(
    "Biologiya darsi uchun o'simlik hujayrasi tuzilishi: yadro, xloroplast va vakuola alohida qatlamlarda, o'quvchi uchun aniq yorliqlar bilan."
  );
  const [aspectRatio, setAspectRatio] = useState('4:3');
  const [thinkingLevel, setThinkingLevel] = useState<'MEDIUM' | 'HIGH'>('MEDIUM');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'layers' | 'texts'>('layers');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!graphics.some((g) => g.id === selectedId)) {
      setSelectedId(graphics[0]?.id ?? '');
    }
  }, [graphics, selectedId]);

  const activeGraphic = graphics.find((g) => g.id === selectedId) ?? graphics[0] ?? null;

  const sanitizedSvg = useMemo(() => {
    if (!activeGraphic) return '';
    return sanitizeSvg(activeGraphic.svgContent);
  }, [activeGraphic]);

  const { layers, texts } = useMemo(() => {
    if (!sanitizedSvg) return { layers: [], texts: [] };
    return parseSvgStructure(sanitizedSvg);
  }, [sanitizedSvg]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/layers/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio,
          thinkingLevel,
        }),
      });
      const data = (await response.json()) as {
        svg?: string;
        previewUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.svg) {
        throw new Error(data.error || 'Qatlamli SVG yaratishda xatolik yuz berdi.');
      }

      const cleanSvg = sanitizeSvg(data.svg);
      const newId = onAddGraphic({
        classroomId: classroom.id,
        title: prompt.trim().slice(0, 60),
        svgContent: cleanSvg,
        previewUrl: data.previewUrl,
        source: 'nano-banana-3',
      });
      setSelectedId(newId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleLayerVisibility = useCallback(
    (layerIdx: number) => {
      if (!activeGraphic) return;
      const updated = mutateSvgDocument(sanitizedSvg, (svgEl) => {
        const groups = Array.from(svgEl.children).filter(
          (el) => el.tagName.toLowerCase() === 'g'
        );
        const target = groups[layerIdx];
        if (!target) return;
        const isHidden = target.getAttribute('display') === 'none';
        if (isHidden) {
          target.removeAttribute('display');
        } else {
          target.setAttribute('display', 'none');
        }
      });
      onUpdateGraphic(activeGraphic.id, { svgContent: updated });
    },
    [activeGraphic, sanitizedSvg, onUpdateGraphic]
  );

  const handleMoveLayer = useCallback(
    (layerIdx: number, direction: -1 | 1) => {
      if (!activeGraphic) return;
      const updated = mutateSvgDocument(sanitizedSvg, (svgEl) => {
        const groups = Array.from(svgEl.children).filter(
          (el) => el.tagName.toLowerCase() === 'g'
        );
        const targetIdx = layerIdx + direction;
        if (targetIdx < 0 || targetIdx >= groups.length) return;
        const current = groups[layerIdx];
        const neighbor = groups[targetIdx];
        if (direction === -1) {
          svgEl.insertBefore(current, neighbor);
        } else {
          svgEl.insertBefore(neighbor, current);
        }
      });
      onUpdateGraphic(activeGraphic.id, { svgContent: updated });
    },
    [activeGraphic, sanitizedSvg, onUpdateGraphic]
  );

  const handleRecolorLayer = useCallback(
    (layerIdx: number, newColor: string) => {
      if (!activeGraphic) return;
      const updated = mutateSvgDocument(sanitizedSvg, (svgEl) => {
        const groups = Array.from(svgEl.children).filter(
          (el) => el.tagName.toLowerCase() === 'g'
        );
        const group = groups[layerIdx];
        if (!group) return;
        const shapes = group.querySelectorAll('rect, path, circle, ellipse, polygon');
        shapes.forEach((shape, i) => {
          if (i === 0 || shape.getAttribute('fill') !== 'none') {
            if (shape.hasAttribute('fill')) {
              shape.setAttribute('fill', newColor);
            }
          }
          if (shape.hasAttribute('stroke')) {
            shape.setAttribute('stroke', newColor);
          }
        });
      });
      onUpdateGraphic(activeGraphic.id, { svgContent: updated });
    },
    [activeGraphic, sanitizedSvg, onUpdateGraphic]
  );

  const handleEditText = useCallback(
    (textIdx: number, newValue: string) => {
      if (!activeGraphic) return;
      const updated = mutateSvgDocument(sanitizedSvg, (svgEl) => {
        const allTexts = Array.from(svgEl.querySelectorAll('text'));
        const target = allTexts[textIdx];
        if (target) {
          target.textContent = newValue;
        }
      });
      onUpdateGraphic(activeGraphic.id, { svgContent: updated });
    },
    [activeGraphic, sanitizedSvg, onUpdateGraphic]
  );

  const handleExportSvg = () => {
    if (!activeGraphic || !sanitizedSvg) return;
    const blob = new Blob([sanitizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = activeGraphic.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/(^-|-$)/g, '');
    a.download = `${slug || 'sinf-grafika'}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCreateSeatingMap = () => {
    const svg = buildDynamicSeatingSvg(classroom, students);
    const id = onAddGraphic({
      classroomId: classroom.id,
      title: `${classroom.name} partalar xaritasi`,
      svgContent: svg,
      source: 'shablon',
    });
    setSelectedId(id);
  };

  const handleCreateLessonPoster = () => {
    const id = onAddGraphic({
      classroomId: classroom.id,
      title: `${classroom.name} dars mavzusi plakati`,
      svgContent: sanitizeSvg(LESSON_POSTER_TEMPLATE_SVG),
      source: 'shablon',
    });
    setSelectedId(id);
  };

  const handleUploadSvg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const clean = sanitizeSvg(content);
      if (!clean.includes('<svg')) {
        setErrorMsg("Yuklangan fayl yaroqli SVG formatida emas.");
        return;
      }
      setErrorMsg(null);
      const id = onAddGraphic({
        classroomId: classroom.id,
        title: file.name.replace(/\.svg$/i, ''),
        svgContent: clean,
        source: 'yuklangan',
      });
      setSelectedId(id);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {classroom.name} — Tahrirlanadigan qatlamli ko‘rgazmali grafikalar
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Parta xaritalari va fan diagrammalarini qatlamlarga ajratish, matnlarni tahrirlash va
            SVG formatida eksport qilish
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCreateSeatingMap}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Parta xaritasi
          </button>
          <button
            type="button"
            onClick={handleCreateLessonPoster}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Dars plakati
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            SVG yuklash
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,image/svg+xml"
            onChange={handleUploadSvg}
            className="hidden"
          />
        </div>
      </div>

      <form
        onSubmit={handleGenerate}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Yangi qatlamli SVG chizma yaratish (Nano Banana 3)
            </label>
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Masalan: Geometriya darsi uchun uchburchak turlari va burchaklari sxemasi..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Nisbat
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="4:3">4:3</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
                <option value="3:4">3:4</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Detallik
              </label>
              <select
                value={thinkingLevel}
                onChange={(e) => setThinkingLevel(e.target.value as 'MEDIUM' | 'HIGH')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="MEDIUM">Standart</option>
                <option value="HIGH">Yuqori aniqlik</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={isGenerating || !prompt.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Yaratilmoqda...
                </>
              ) : (
                <>
                  <Layers className="h-4 w-4" />
                  Qatlamli SVG yaratish
                </>
              )}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </form>

      {graphics.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            Ushbu sinf uchun saqlangan qatlamli grafikalar yo‘q.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Yuqoridagi “Parta xaritasi” yoki “Dars plakati” tugmasini bosing yoxud yangi SVG
            yarating.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {graphics.map((gfx) => (
                  <button
                    key={gfx.id}
                    type="button"
                    onClick={() => setSelectedId(gfx.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap max-w-[220px] truncate ${
                      activeGraphic?.id === gfx.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {gfx.title}
                  </button>
                ))}
              </div>

              {activeGraphic && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportSvg}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .SVG yuklab olish
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGraphic(activeGraphic.id)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                    aria-label="Grafikani o‘chirish"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {activeGraphic && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
                  <span>{activeGraphic.title}</span>
                  <span className="font-mono tabular-nums">
                    {layers.length} qatlam · {texts.length} matn elementi
                  </span>
                </div>

                <div
                  className="flex min-h-[380px] items-center justify-center overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 [&>svg]:max-h-[520px] [&>svg]:w-full [&>svg]:h-auto"
                  dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white lg:col-span-4 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full">
                <button
                  type="button"
                  onClick={() => setInspectorTab('layers')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    inspectorTab === 'layers'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Qatlamlar ({layers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('texts')}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    inspectorTab === 'texts'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <TypeIcon className="h-3.5 w-3.5" />
                  Matnlar ({texts.length})
                </button>
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-[560px]">
              {inspectorTab === 'layers' ? (
                layers.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">
                    Ushbu SVG ichida ajratilgan &lt;g&gt; qatlamlari topilmadi.
                  </p>
                ) : (
                  layers.map((layer) => (
                    <div key={`${layer.id}-${layer.index}`} className="p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {layer.name}
                          </p>
                          <p className="font-mono text-[11px] tabular-nums text-slate-500">
                            #{layer.id} · {layer.textCount} matn
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleLayerVisibility(layer.index)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            title={layer.visible ? 'Qatlamni yashirish' : 'Qatlamni ko‘rsatish'}
                          >
                            {layer.visible ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={layer.index === 0}
                            onClick={() => handleMoveLayer(layer.index, -1)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                            title="Yuqoriga surish"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={layer.index === layers.length - 1}
                            onClick={() => handleMoveLayer(layer.index, 1)}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                            title="Pastga surish"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-slate-500">
                          <Palette className="h-3.5 w-3.5" />
                          Qatlam rangi
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={layer.primaryColor}
                            onChange={(e) => handleRecolorLayer(layer.index, e.target.value)}
                            className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                            aria-label={`${layer.name} rangi`}
                          />
                          <span className="font-mono text-[11px] uppercase text-slate-600">
                            {layer.primaryColor}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                )
              ) : texts.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  Ushbu SVG ichida &lt;text&gt; elementlari topilmadi.
                </p>
              ) : (
                texts.map((item) => (
                  <div key={item.index} className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate font-medium">{item.layerName}</span>
                      <span className="font-mono tabular-nums">#{item.index + 1}</span>
                    </div>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => handleEditText(item.index, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
