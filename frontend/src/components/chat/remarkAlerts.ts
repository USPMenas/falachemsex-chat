/**
 * Plugin remark mínimo: converte blockquotes no formato de alertas do GitHub
 * (`> [!NOTE]`, `> [!WARNING]`, `> [!CAUTION]`, `> [!URGENT]`) em alertas da interface.
 * Tipos locais simplificados para não depender de @types/mdast.
 */
export type AlertMarker = 'info' | 'attention' | 'urgent';

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> };
}

const MARKERS: Record<string, AlertMarker> = {
  NOTE: 'info',
  INFO: 'info',
  TIP: 'info',
  IMPORTANT: 'attention',
  WARNING: 'attention',
  CAUTION: 'urgent',
  URGENT: 'urgent',
};

const PATTERN = /^\[!(\w+)\]\s*/;

function visit(node: MdNode): void {
  if (node.type === 'blockquote') {
    const paragraph = node.children?.[0];
    const text = paragraph?.type === 'paragraph' ? paragraph.children?.[0] : undefined;
    const match = text?.type === 'text' && text.value ? PATTERN.exec(text.value) : null;
    const level = match ? MARKERS[match[1]!.toUpperCase()] : undefined;
    if (text && match && level) {
      text.value = text.value!.slice(match[0].length);
      if (!text.value && paragraph?.children?.length === 1) node.children!.shift();
      node.data = { ...node.data, hProperties: { ...node.data?.hProperties, 'data-alert': level } };
    }
  }
  node.children?.forEach(visit);
}

export function remarkAlerts() {
  return (tree: unknown) => visit(tree as MdNode);
}
