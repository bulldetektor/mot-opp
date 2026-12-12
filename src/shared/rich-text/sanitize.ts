/**
 * Server-side sanitiser for Tiptap JSON (spec §7, minus images). The result is
 * always a valid `doc` the editor can load back: only whitelisted nodes, marks
 * and attributes survive, and the content model is respected.
 */
import { MAX_RICH_TEXT_DEPTH, type RichTextMark, type RichTextNode } from './render';

const MAX_RAW_LENGTH = 100_000;
const SAFE_LINK = /^(https?:|mailto:)/i;

type Raw = { type?: unknown; attrs?: unknown; content?: unknown; text?: unknown; marks?: unknown };

function asRaw(value: unknown): Raw | null {
	return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null;
}

function rawChildren(node: Raw): Raw[] {
	if (!Array.isArray(node.content)) return [];
	return node.content.map(asRaw).filter((child): child is Raw => child !== null);
}

function rawAttrs(node: Raw): Record<string, unknown> {
	return asRaw(node.attrs) ?? {};
}

function sanitizeMarks(value: unknown): RichTextMark[] {
	if (!Array.isArray(value)) return [];
	const marks: RichTextMark[] = [];
	for (const entry of value) {
		const mark = asRaw(entry);
		if (!mark || marks.some((m) => m.type === mark.type)) continue;
		if (mark.type === 'bold' || mark.type === 'italic') {
			marks.push({ type: mark.type });
		} else if (mark.type === 'link') {
			const href = rawAttrs(mark).href;
			if (typeof href === 'string' && SAFE_LINK.test(href)) {
				marks.push({ type: 'link', attrs: { href } });
			}
		}
	}
	return marks;
}

/** Inline content: text and hard breaks. Unknown wrappers are unwrapped, images dropped. */
function sanitizeInline(nodes: Raw[], depth: number): RichTextNode[] {
	if (depth > MAX_RICH_TEXT_DEPTH) return [];
	const out: RichTextNode[] = [];
	for (const node of nodes) {
		if (node.type === 'text') {
			if (typeof node.text !== 'string' || node.text === '') continue;
			const marks = sanitizeMarks(node.marks);
			out.push(
				marks.length > 0
					? { type: 'text', text: node.text, marks }
					: { type: 'text', text: node.text }
			);
		} else if (node.type === 'hardBreak') {
			out.push({ type: 'hardBreak' });
		} else if (node.type !== 'image') {
			out.push(...sanitizeInline(rawChildren(node), depth + 1));
		}
	}
	return out;
}

function withContent(node: RichTextNode, content: RichTextNode[]): RichTextNode {
	return content.length > 0 ? { ...node, content } : node;
}

function sanitizeListItem(blocks: RichTextNode[]): RichTextNode {
	const content = blocks[0]?.type === 'paragraph' ? blocks : [{ type: 'paragraph' }, ...blocks];
	return { type: 'listItem', content };
}

function sanitizeList(node: Raw, depth: number): RichTextNode | null {
	const items: RichTextNode[] = [];
	for (const child of rawChildren(node)) {
		const blocks =
			child.type === 'listItem'
				? sanitizeBlocks(rawChildren(child), depth + 2)
				: sanitizeBlocks([child], depth + 2);
		if (child.type === 'listItem' || blocks.length > 0) items.push(sanitizeListItem(blocks));
	}
	if (items.length === 0) return null;
	const list: RichTextNode = { type: node.type as string, content: items };
	if (node.type === 'orderedList') {
		const start = rawAttrs(node).start;
		if (typeof start === 'number' && Number.isInteger(start) && start >= 1) list.attrs = { start };
	}
	return list;
}

/** Block content. Loose inline runs are wrapped in paragraphs; unknown nodes are unwrapped. */
function sanitizeBlocks(nodes: Raw[], depth: number): RichTextNode[] {
	if (depth > MAX_RICH_TEXT_DEPTH) return [];
	const out: RichTextNode[] = [];
	let run: Raw[] = [];
	const flush = () => {
		const inline = sanitizeInline(run, depth + 1);
		if (inline.length > 0) out.push({ type: 'paragraph', content: inline });
		run = [];
	};
	for (const node of nodes) {
		switch (node.type) {
			case 'text':
			case 'hardBreak':
				run.push(node);
				continue;
			case 'image':
				continue;
		}
		flush();
		switch (node.type) {
			case 'paragraph':
				out.push(withContent({ type: 'paragraph' }, sanitizeInline(rawChildren(node), depth + 1)));
				break;
			case 'heading': {
				const level = rawAttrs(node).level;
				const attrs = { level: typeof level === 'number' && level >= 3 ? 3 : 2 };
				out.push(
					withContent({ type: 'heading', attrs }, sanitizeInline(rawChildren(node), depth + 1))
				);
				break;
			}
			case 'bulletList':
			case 'orderedList': {
				const list = sanitizeList(node, depth);
				if (list) out.push(list);
				break;
			}
			case 'blockquote': {
				const content = sanitizeBlocks(rawChildren(node), depth + 1);
				if (content.length > 0) out.push({ type: 'blockquote', content });
				break;
			}
			case 'horizontalRule':
				out.push({ type: 'horizontalRule' });
				break;
			default:
				out.push(...sanitizeBlocks(rawChildren(node), depth + 1));
		}
	}
	flush();
	return out;
}

const emptyDoc = (): RichTextNode => ({ type: 'doc', content: [{ type: 'paragraph' }] });

/** Always returns a `doc`; anything that is not a document becomes an empty one. */
export function sanitizeRichText(input: unknown): RichTextNode {
	const root = asRaw(input);
	if (!root || root.type !== 'doc') return emptyDoc();
	const content = sanitizeBlocks(rawChildren(root), 1);
	return content.length > 0 ? { type: 'doc', content } : emptyDoc();
}

/** Parses the form's hidden `description` field and sanitises it. */
export function parseRichTextField(
	raw: string
): { ok: true; doc: RichTextNode } | { ok: false; error: string } {
	if (raw.length > MAX_RAW_LENGTH) return { ok: false, error: 'Beskrivelsen er for lang.' };
	if (raw.trim() === '') return { ok: true, doc: emptyDoc() };
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return {
			ok: false,
			error: 'Beskrivelsen kunne ikke leses. Last siden på nytt og prøv igjen.'
		};
	}
	return { ok: true, doc: sanitizeRichText(parsed) };
}
