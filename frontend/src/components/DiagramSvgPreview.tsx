import { useEffect, useState } from 'react';
import { renderDiagramSvg } from '../api/client';
import { DiagramSpec, PdfThemeId } from '../types/notes';

interface DiagramSvgPreviewProps {
  spec: DiagramSpec;
  themeId: PdfThemeId;
}

export function DiagramSvgPreview({ spec, themeId }: DiagramSvgPreviewProps) {
  const [svg, setSvg] = useState<string>('');

  useEffect(() => {
    let active = true;
    renderDiagramSvg(spec, themeId).then((res) => {
      if (active) setSvg(res);
    });
    return () => {
      active = false;
    };
  }, [spec, themeId]);

  if (!svg) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950">
      <div className="mb-2 flex items-center gap-2">
        <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
          {spec.type.replace('_', ' ')}
        </span>
        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
          {spec.title}
        </span>
      </div>
      <div className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: svg }} />
      {spec.caption && (
        <p className="mt-1.5 text-center text-[11px] italic text-slate-500 dark:text-slate-400">
          {spec.caption}
        </p>
      )}
    </div>
  );
}
