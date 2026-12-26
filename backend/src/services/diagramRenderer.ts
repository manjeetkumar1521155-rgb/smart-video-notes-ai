import { PdfThemePalette } from '../config.js';
import { DiagramEdge, DiagramNode, DiagramSpec } from '../types/notes.js';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxChars = 20): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

interface PositionedNode {
  node: DiagramNode;
  labelLines: string[];
  subLines: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  layer: number;
}

function roleColors(
  role: DiagramNode['role'],
  theme: PdfThemePalette
): { fill: string; stroke: string; badge: string; text: string } {
  switch (role) {
    case 'start':
      return { fill: '#ECFDF5', stroke: '#059669', badge: '#059669', text: '#064E3B' };
    case 'end':
      return { fill: '#FFF1F2', stroke: '#E11D48', badge: '#E11D48', text: '#881337' };
    case 'decision':
      return { fill: '#FEFCE8', stroke: '#D97706', badge: '#D97706', text: '#78350F' };
    case 'data':
      return { fill: '#F5F3FF', stroke: '#7C3AED', badge: '#7C3AED', text: '#4C1D95' };
    case 'highlight':
      return { fill: '#EFF6FF', stroke: theme.primary, badge: theme.primary, text: '#1E3A8A' };
    case 'layer':
      return { fill: '#F0FDFA', stroke: '#0D9488', badge: '#0D9488', text: '#134E4A' };
    case 'process':
    default:
      return { fill: theme.softBg, stroke: theme.primary, badge: theme.primary, text: '#0F172A' };
  }
}

export function renderDiagramToSvg(spec: DiagramSpec, theme: PdfThemePalette): string {
  const nodes = spec.nodes || [];
  const edges = spec.edges || [];
  if (nodes.length === 0) return '';

  const direction: 'TB' | 'LR' =
    spec.direction || (nodes.length <= 4 && spec.type === 'process' ? 'LR' : 'TB');

  // Assign topological layers safely (handles cycles)
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (adj.has(e.from) && inDegree.has(e.to) && e.from !== e.to) {
      adj.get(e.from)!.push(e.to);
      inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
    }
  }

  const layerMap = new Map<string, number>();
  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDegree.get(n.id) || 0) === 0) {
      queue.push(n.id);
      layerMap.set(n.id, 0);
    }
  }
  if (queue.length === 0) {
    queue.push(nodes[0].id);
    layerMap.set(nodes[0].id, 0);
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visited.add(curr);
    const currLayer = layerMap.get(curr) || 0;
    for (const nxt of adj.get(curr) || []) {
      const existing = layerMap.get(nxt) ?? -1;
      if (currLayer + 1 > existing && currLayer + 1 < nodes.length + 2) {
        layerMap.set(nxt, currLayer + 1);
      }
      if (!visited.has(nxt)) {
        queue.push(nxt);
      }
    }
  }

  // Ensure disconnected nodes get placed cleanly
  let fallbackLayer = 0;
  for (const n of nodes) {
    if (!layerMap.has(n.id)) {
      layerMap.set(n.id, fallbackLayer++);
    }
  }

  // Group by layer; keep max 3 nodes per visual row/col to prevent horizontal overflow on A4
  const layersMap = new Map<number, DiagramNode[]>();
  for (const n of nodes) {
    const l = layerMap.get(n.id) || 0;
    if (!layersMap.has(l)) layersMap.set(l, []);
    layersMap.get(l)!.push(n);
  }

  const sortedLayers = Array.from(layersMap.keys()).sort((a, b) => a - b);
  const visualRows: DiagramNode[][] = [];
  for (const l of sortedLayers) {
    const group = layersMap.get(l)!;
    const maxPerRow = direction === 'LR' ? 2 : 3;
    for (let i = 0; i < group.length; i += maxPerRow) {
      visualRows.push(group.slice(i, i + maxPerRow));
    }
  }

  // Compute box dimensions
  const nodeMeta = new Map<
    string,
    { labelLines: string[]; subLines: string[]; w: number; h: number }
  >();
  for (const n of nodes) {
    const labelLines = wrapText(n.label, 20);
    const subLines = n.sublabel ? wrapText(n.sublabel, 24) : [];
    const maxLineChars = Math.max(
      10,
      ...labelLines.map((l) => l.length),
      ...subLines.map((l) => l.length)
    );
    const w = Math.min(215, Math.max(132, maxLineChars * 7.8 + 30));
    const h = 24 + labelLines.length * 16 + (subLines.length > 0 ? subLines.length * 13 + 6 : 0);
    nodeMeta.set(n.id, { labelLines, subLines, w, h });
  }

  const padding = 28;
  const gapX = direction === 'LR' ? 58 : 34;
  const gapY = direction === 'LR' ? 36 : 54;

  const positioned = new Map<string, PositionedNode>();

  if (direction === 'TB') {
    const rowWidths = visualRows.map(
      (row) =>
        row.reduce((sum, n) => sum + nodeMeta.get(n.id)!.w, 0) +
        Math.max(0, row.length - 1) * gapX
    );
    const maxContentWidth = Math.max(360, ...rowWidths);
    let cursorY = padding;

    visualRows.forEach((row, rIdx) => {
      const rowW = rowWidths[rIdx];
      let cursorX = padding + (maxContentWidth - rowW) / 2;
      let rowMaxH = 0;
      for (const n of row) {
        const meta = nodeMeta.get(n.id)!;
        positioned.set(n.id, {
          node: n,
          labelLines: meta.labelLines,
          subLines: meta.subLines,
          x: cursorX,
          y: cursorY,
          w: meta.w,
          h: meta.h,
          layer: rIdx,
        });
        cursorX += meta.w + gapX;
        rowMaxH = Math.max(rowMaxH, meta.h);
      }
      cursorY += rowMaxH + gapY;
    });

    var svgWidth = maxContentWidth + padding * 2;
    var svgHeight = cursorY - gapY + padding;
  } else {
    const colHeights = visualRows.map(
      (col) =>
        col.reduce((sum, n) => sum + nodeMeta.get(n.id)!.h, 0) +
        Math.max(0, col.length - 1) * gapY
    );
    const maxContentHeight = Math.max(180, ...colHeights);
    let cursorX = padding;

    visualRows.forEach((col, cIdx) => {
      const colH = colHeights[cIdx];
      let cursorY = padding + (maxContentHeight - colH) / 2;
      let colMaxW = 0;
      for (const n of col) {
        const meta = nodeMeta.get(n.id)!;
        positioned.set(n.id, {
          node: n,
          labelLines: meta.labelLines,
          subLines: meta.subLines,
          x: cursorX,
          y: cursorY,
          w: meta.w,
          h: meta.h,
          layer: cIdx,
        });
        cursorY += meta.h + gapY;
        colMaxW = Math.max(colMaxW, meta.w);
      }
      cursorX += colMaxW + gapX;
    });

    var svgWidth = cursorX - gapX + padding;
    var svgHeight = maxContentHeight + padding * 2;
  }

  const markerId = `arrow-${spec.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const edgeSvgs: string[] = [];
  edges.forEach((e: DiagramEdge, idx: number) => {
    const fromNode = positioned.get(e.from);
    const toNode = positioned.get(e.to);
    if (!fromNode || !toNode) return;

    let x1: number;
    let y1: number;
    let x2: number;
    let y2: number;
    let d: string;

    if (direction === 'TB') {
      if (fromNode.layer < toNode.layer) {
        x1 = fromNode.x + fromNode.w / 2;
        y1 = fromNode.y + fromNode.h;
        x2 = toNode.x + toNode.w / 2;
        y2 = toNode.y;
        const midY = (y1 + y2) / 2;
        d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
      } else if (fromNode.layer === toNode.layer) {
        const leftToRight = fromNode.x < toNode.x;
        x1 = leftToRight ? fromNode.x + fromNode.w : fromNode.x;
        y1 = fromNode.y + fromNode.h / 2;
        x2 = leftToRight ? toNode.x : toNode.x + toNode.w;
        y2 = toNode.y + toNode.h / 2;
        const midX = (x1 + x2) / 2;
        d = `M ${x1} ${y1} Q ${midX} ${y1 - 18}, ${x2} ${y2}`;
      } else {
        // Back edge routed along outer right edge
        x1 = fromNode.x + fromNode.w;
        y1 = fromNode.y + fromNode.h / 2;
        x2 = toNode.x + toNode.w;
        y2 = toNode.y + toNode.h / 2;
        const ctrlX = Math.max(x1, x2) + 34 + (idx % 2) * 14;
        d = `M ${x1} ${y1} C ${ctrlX} ${y1}, ${ctrlX} ${y2}, ${x2} ${y2}`;
      }
    } else {
      if (fromNode.layer < toNode.layer) {
        x1 = fromNode.x + fromNode.w;
        y1 = fromNode.y + fromNode.h / 2;
        x2 = toNode.x;
        y2 = toNode.y + toNode.h / 2;
        const midX = (x1 + x2) / 2;
        d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
      } else {
        x1 = fromNode.x + fromNode.w / 2;
        y1 = fromNode.y + fromNode.h;
        x2 = toNode.x + toNode.w / 2;
        y2 = toNode.y;
        const midY = (y1 + y2) / 2;
        d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
      }
    }

    const dashAttr = e.style === 'dashed' ? 'stroke-dasharray="5,4"' : '';
    edgeSvgs.push(
      `<path d="${d}" fill="none" stroke="${theme.primary}" stroke-width="2" ${dashAttr} marker-end="url(#${markerId})" opacity="0.85" />`
    );

    if (e.label) {
      const lx = (x1 + x2) / 2;
      const ly = (y1 + y2) / 2;
      const labelText = escapeXml(e.label);
      const pillW = Math.min(130, Math.max(46, e.label.length * 6.5 + 14));
      edgeSvgs.push(
        `<g transform="translate(${lx}, ${ly})">
          <rect x="${-pillW / 2}" y="-10" width="${pillW}" height="20" rx="10" fill="#FFFFFF" stroke="${theme.borderTint}" stroke-width="1.2" />
          <text x="0" y="3.5" text-anchor="middle" font-size="10" font-weight="600" fill="#334155">${labelText}</text>
        </g>`
      );
    }
  });

  const nodeSvgs: string[] = [];
  for (const p of positioned.values()) {
    const colors = roleColors(p.node.role, theme);
    const rx = p.node.role === 'start' || p.node.role === 'end' ? 18 : 10;

    let textY = p.y + 20;
    const labelTspans = p.labelLines
      .map((line, i) => {
        const y = textY + i * 16;
        return `<text x="${p.x + p.w / 2}" y="${y}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${colors.text}">${escapeXml(line)}</text>`;
      })
      .join('');

    const subStartY = textY + p.labelLines.length * 16 + 4;
    const subTspans = p.subLines
      .map((line, i) => {
        const y = subStartY + i * 13;
        return `<text x="${p.x + p.w / 2}" y="${y}" text-anchor="middle" font-size="10.5" font-weight="500" fill="#475569">${escapeXml(line)}</text>`;
      })
      .join('');

    // Top accent bar inside card
    nodeSvgs.push(`
      <g>
        <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${rx}" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2" />
        <rect x="${p.x + 8}" y="${p.y + 4}" width="${p.w - 16}" height="3" rx="1.5" fill="${colors.badge}" opacity="0.85" />
        ${labelTspans}
        ${subTspans}
      </g>
    `);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(svgWidth)} ${Math.ceil(
    svgHeight
  )}" width="100%" style="max-height: 360px; height: auto; display: block; font-family: 'Plus Jakarta Sans', 'Noto Sans', 'Noto Sans Devanagari', sans-serif;">
    <defs>
      <marker id="${markerId}" markerWidth="9" markerHeight="9" refX="7.5" refY="4.5" orient="auto">
        <path d="M 0 1 L 8 4.5 L 0 8 z" fill="${theme.primary}" />
      </marker>
    </defs>
    <rect x="0" y="0" width="${Math.ceil(svgWidth)}" height="${Math.ceil(
    svgHeight
  )}" rx="12" fill="#FAFCFF" stroke="#E2E8F0" stroke-width="1" />
    ${edgeSvgs.join('\n')}
    ${nodeSvgs.join('\n')}
  </svg>`;
}
