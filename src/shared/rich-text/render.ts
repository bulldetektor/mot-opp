/**
 * Rendering of Tiptap JSON (spec §7). Only the allowed nodes and marks produce
 * markup; everything else is dropped (its text kept). Stored HTML is never trusted.
 */

export type RichTextMark = { type: string; attrs?: Record<string, unknown> };
export type RichTextNode = {
	type: string;
	attrs?: Record<string, unknown>;
	content?: RichTextNode[];
	text?: string;
	marks?: RichTextMark[];
};

/** Maximum nesting depth (the doc is level 0); deeper nodes are ignored. Shared with the sanitiser. */
export const MAX_RICH_TEXT_DEPTH = 20;

/** Link targets the renderer, the sanitiser and the editor accept. */
export const SAFE_LINK = /^(https?:|mailto:)/i;
const SAFE_IMAGE = /^https?:/i;

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function isNode(value: unknown): value is RichTextNode {
	return (
		typeof value === 'object' && value !== null && typeof (value as RichTextNode).type === 'string'
	);
}

function children(node: RichTextNode): RichTextNode[] {
	return Array.isArray(node.content) ? node.content.filter(isNode) : [];
}

function stringAttr(node: { attrs?: Record<string, unknown> }, name: string): string {
	const value = node.attrs?.[name];
	return typeof value === 'string' ? value : '';
}

function renderText(node: RichTextNode): string {
	let html = escapeHtml(typeof node.text === 'string' ? node.text : '');
	const marks = Array.isArray(node.marks) ? node.marks : [];
	for (const mark of marks) {
		if (mark?.type === 'bold') html = `<strong>${html}</strong>`;
		else if (mark?.type === 'italic') html = `<em>${html}</em>`;
		else if (mark?.type === 'link') {
			const href = stringAttr(mark, 'href');
			if (SAFE_LINK.test(href)) {
				html = `<a href="${escapeHtml(href)}" rel="noopener noreferrer">${html}</a>`;
			}
		}
	}
	return html;
}

function renderNode(node: RichTextNode, depth: number): string {
	if (depth > MAX_RICH_TEXT_DEPTH) return '';
	const inner = () =>
		children(node)
			.map((child) => renderNode(child, depth + 1))
			.join('');
	switch (node.type) {
		case 'text':
			return renderText(node);
		case 'paragraph':
			return `<p>${inner()}</p>`;
		case 'heading': {
			const tag = Number(node.attrs?.level) >= 3 ? 'h3' : 'h2';
			return `<${tag}>${inner()}</${tag}>`;
		}
		case 'bulletList':
			return `<ul>${inner()}</ul>`;
		case 'orderedList':
			return `<ol>${inner()}</ol>`;
		case 'listItem':
			return `<li>${inner()}</li>`;
		case 'blockquote':
			return `<blockquote>${inner()}</blockquote>`;
		case 'horizontalRule':
			return '<hr>';
		case 'hardBreak':
			return '<br>';
		case 'image': {
			const src = stringAttr(node, 'src');
			if (!SAFE_IMAGE.test(src)) return '';
			return `<img src="${escapeHtml(src)}" alt="${escapeHtml(stringAttr(node, 'alt'))}" loading="lazy">`;
		}
		default:
			// Unknown node: keep its content, drop the node itself.
			return inner();
	}
}

function asDoc(doc: unknown): RichTextNode | null {
	return isNode(doc) && doc.type === 'doc' ? doc : null;
}

/** Safe HTML for the web page. */
export function renderWebHtml(doc: unknown): string {
	const root = asDoc(doc);
	return root
		? children(root)
				.map((child) => renderNode(child, 1))
				.join('')
		: '';
}

function inlineText(node: RichTextNode, depth: number): string {
	if (depth > MAX_RICH_TEXT_DEPTH) return '';
	if (node.type === 'text') return typeof node.text === 'string' ? node.text : '';
	if (node.type === 'hardBreak') return '\n';
	if (node.type === 'image') return stringAttr(node, 'alt');
	return children(node)
		.map((child) => inlineText(child, depth + 1))
		.join('');
}

/** Prefixes the first line with `marker` and indents the rest to line up under it. */
function withMarker(marker: string, body: string): string {
	const indent = ' '.repeat(marker.length);
	return body
		.split('\n')
		.map((line, i) => (i === 0 ? marker + line : line === '' ? line : indent + line))
		.join('\n');
}

function listItemText(item: RichTextNode, depth: number): string {
	return children(item)
		.map((child) => blockText(child, depth + 1))
		.filter((block) => block !== '')
		.join('\n');
}

function blockText(node: RichTextNode, depth: number): string {
	if (depth > MAX_RICH_TEXT_DEPTH) return '';
	switch (node.type) {
		case 'bulletList':
			return children(node)
				.map((item) => withMarker('- ', listItemText(item, depth + 1)))
				.join('\n');
		case 'orderedList':
			return children(node)
				.map((item, i) => withMarker(`${i + 1}. `, listItemText(item, depth + 1)))
				.join('\n');
		case 'blockquote':
			return children(node)
				.map((child) => blockText(child, depth + 1))
				.filter((block) => block !== '')
				.join('\n\n');
		case 'horizontalRule':
			return '---';
		default:
			return inlineText(node, depth);
	}
}

/** Plain text, e.g. for calendar descriptions and the e-mail text part. */
export function toPlainText(doc: unknown): string {
	const root = asDoc(doc);
	if (!root) return '';
	return children(root)
		.map((child) => blockText(child, 1))
		.filter((block) => block !== '')
		.join('\n\n');
}
