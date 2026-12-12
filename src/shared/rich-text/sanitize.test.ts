import { describe, expect, it } from 'vitest';
import { MAX_RICH_TEXT_DEPTH } from './render';
import { parseRichTextField, sanitizeRichText } from './sanitize';

const text = (value: unknown, marks?: unknown[]) => ({ type: 'text', text: value, marks });
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const doc = (...content: unknown[]) => ({ type: 'doc', content });
const emptyDoc = { type: 'doc', content: [{ type: 'paragraph' }] };

describe('sanitizeRichText', () => {
	it('keeps every allowed node and mark unchanged', () => {
		const input = {
			type: 'doc',
			content: [
				{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'H2' }] },
				{ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'H3' }] },
				{
					type: 'paragraph',
					content: [
						{ type: 'text', text: 'fet', marks: [{ type: 'bold' }] },
						{ type: 'hardBreak' },
						{ type: 'text', text: 'kursiv', marks: [{ type: 'italic' }] },
						{
							type: 'text',
							text: 'lenke',
							marks: [{ type: 'link', attrs: { href: 'https://example.org' } }]
						},
						{
							type: 'text',
							text: 'mail',
							marks: [{ type: 'link', attrs: { href: 'mailto:a@b.no' } }]
						}
					]
				},
				{
					type: 'bulletList',
					content: [{ type: 'listItem', content: [paragraph(text('a'))] }]
				},
				{
					type: 'orderedList',
					attrs: { start: 3 },
					content: [
						{
							type: 'listItem',
							content: [
								paragraph(text('b')),
								{
									type: 'bulletList',
									content: [{ type: 'listItem', content: [paragraph(text('c'))] }]
								}
							]
						}
					]
				},
				{ type: 'blockquote', content: [paragraph(text('sitat'))] },
				{ type: 'horizontalRule' }
			]
		};
		expect(sanitizeRichText(structuredClone(input))).toEqual(input);
	});

	it('returns an empty document for anything that is not a doc', () => {
		expect(sanitizeRichText(null)).toEqual(emptyDoc);
		expect(sanitizeRichText('x')).toEqual(emptyDoc);
		expect(sanitizeRichText({ type: 'paragraph' })).toEqual(emptyDoc);
		expect(sanitizeRichText({ type: 'doc' })).toEqual(emptyDoc);
	});

	it('maps heading levels to 2 and 3', () => {
		const out = sanitizeRichText(
			doc(
				{ type: 'heading', attrs: { level: 1 }, content: [text('A')] },
				{ type: 'heading', attrs: { level: 4 }, content: [text('B')] }
			)
		);
		expect(out.content?.map((n) => n.attrs)).toEqual([{ level: 2 }, { level: 3 }]);
	});

	it('removes links with unsafe schemes but keeps the text', () => {
		const out = sanitizeRichText(
			doc(paragraph(text('klikk', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])))
		);
		expect(out).toEqual(doc(paragraph({ type: 'text', text: 'klikk' })));
	});

	it('drops unknown attributes', () => {
		const out = sanitizeRichText(
			doc({ type: 'paragraph', attrs: { onclick: 'x' }, content: [text('a')] })
		);
		expect(out.content?.[0]).toEqual({ type: 'paragraph', content: [{ type: 'text', text: 'a' }] });
	});

	it('removes images', () => {
		const out = sanitizeRichText(
			doc(
				{ type: 'image', attrs: { src: 'https://cdn.example.org/a.png' } },
				paragraph(text('a'), { type: 'image', attrs: { src: 'https://cdn.example.org/a.png' } })
			)
		);
		expect(out).toEqual(doc(paragraph({ type: 'text', text: 'a' })));
	});

	it('keeps the children of unknown nodes in a paragraph', () => {
		const out = sanitizeRichText(doc({ type: 'codeBlock', content: [text('x')] }));
		expect(out).toEqual(doc(paragraph({ type: 'text', text: 'x' })));
	});

	it('removes strike and code marks', () => {
		const out = sanitizeRichText(doc(paragraph(text('a', [{ type: 'strike' }, { type: 'code' }]))));
		expect(out).toEqual(doc(paragraph({ type: 'text', text: 'a' })));
	});

	it('drops text nodes without a string text', () => {
		const out = sanitizeRichText(doc(paragraph(text(5), text(undefined), text(''), text('ok'))));
		expect(out).toEqual(doc(paragraph({ type: 'text', text: 'ok' })));
	});

	it('keeps an orderedList start only when it is an integer of at least 1', () => {
		const list = (start: unknown) => ({
			type: 'orderedList',
			attrs: { start },
			content: [{ type: 'listItem', content: [paragraph(text('a'))] }]
		});
		const attrsOf = (start: unknown) => sanitizeRichText(doc(list(start))).content?.[0].attrs;
		expect(attrsOf(4)).toEqual({ start: 4 });
		expect(attrsOf(0)).toBeUndefined();
		expect(attrsOf(1.5)).toBeUndefined();
		expect(attrsOf('2')).toBeUndefined();
	});

	it('produces list items the editor can load: block content starting with a paragraph', () => {
		const out = sanitizeRichText(
			doc({ type: 'bulletList', content: [{ type: 'listItem', content: [text('løs tekst')] }] })
		);
		expect(out).toEqual(
			doc({
				type: 'bulletList',
				content: [{ type: 'listItem', content: [paragraph({ type: 'text', text: 'løs tekst' })] }]
			})
		);
	});

	it('drops content nested deeper than the maximum depth', () => {
		let node: Record<string, unknown> = { type: 'paragraph', content: [text('bunn')] };
		for (let i = 0; i < 50; i++) node = { type: 'blockquote', content: [node] };
		const out = sanitizeRichText(doc(node));
		let depth = 0;
		let cursor: { content?: unknown[] } | undefined = out;
		while (cursor?.content?.length) {
			depth++;
			cursor = cursor.content[0] as { content?: unknown[] };
		}
		expect(depth).toBeLessThanOrEqual(MAX_RICH_TEXT_DEPTH);
		expect(JSON.stringify(out)).not.toContain('bunn');
	});
});

describe('parseRichTextField', () => {
	it('treats an empty string as an empty document', () => {
		expect(parseRichTextField('')).toEqual({ ok: true, doc: emptyDoc });
	});

	it('parses and sanitises valid JSON', () => {
		const raw = JSON.stringify(doc(paragraph(text('hei')), { type: 'image', attrs: { src: 'x' } }));
		expect(parseRichTextField(raw)).toEqual({ ok: true, doc: doc(paragraph(text('hei'))) });
	});

	it('rejects raw input over 100 000 characters', () => {
		expect(parseRichTextField('x'.repeat(100_001))).toEqual({
			ok: false,
			error: 'Beskrivelsen er for lang.'
		});
	});

	it('rejects invalid JSON', () => {
		expect(parseRichTextField('{nope')).toEqual({
			ok: false,
			error: 'Beskrivelsen kunne ikke leses. Last siden på nytt og prøv igjen.'
		});
	});
});
