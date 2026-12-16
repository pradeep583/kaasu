export interface Option {
  value: string;
  text: string;
  disabled: boolean;
}

const textOf = (node: unknown): string => (Array.isArray(node) ? node.map(textOf).join("") : typeof node === "string" || typeof node === "number" ? String(node) : "");

/** Read <option> elements, including ones produced by .map() or wrapped in fragments. */
export function flattenOptions(nodes: unknown[], isElement: (n: unknown) => boolean): Option[] {
  return nodes.flatMap((n) => {
    if (Array.isArray(n)) return flattenOptions(n, isElement);
    if (!isElement(n)) return [];
    const el = n as { type: unknown; props: { value?: unknown; children?: unknown; disabled?: boolean } };
    if (el.type !== "option") return flattenOptions([el.props.children].flat(), isElement);
    const text = textOf(el.props.children);
    return [{ value: String(el.props.value ?? text), text, disabled: Boolean(el.props.disabled) }];
  });
}

/** Type-to-find: the next option starting with what was typed, looking after the current one first. */
export function nextMatch(labels: string[], typed: string, from: number): number {
  const q = typed.toLowerCase();
  // One letter pressed again moves to the next option; a longer word may keep the current one.
  const start = q.length === 1 ? from + 1 : from;
  for (let i = 0; i < labels.length; i++) {
    const at = (start + i) % labels.length;
    if (labels[at]!.toLowerCase().startsWith(q)) return at;
  }
  return -1;
}
