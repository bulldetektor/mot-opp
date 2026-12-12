import { describe, expect, it } from 'vitest';
import { MAX_RICH_TEXT_DEPTH, renderWebHtml, toPlainText } from './render';

const text = (value: string, marks?: unknown[]) => ({ type: 'text', text: value, marks });
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const doc = (...content: unknown[]) => ({ type: 'doc', content });

/** Same description as the "julemote" meeting in supabase/seed.sql. */
const programme = doc(
	{ type: 'heading', attrs: { level: 2 }, content: [text('Program')] },
	{
		type: 'bulletList',
		content: [
			{ type: 'listItem', content: [paragraph(text('Lynforedrag'))] },
			{
				type: 'listItem',
				content: [paragraph(text('Gløgg', [{ type: 'bold' }]), text(' og pepperkaker'))]
			}
		]
	},
	paragraph(
		text('Les mer på '),
		text('example.org', [{ type: 'link', attrs: { href: 'https://example.org' } }]),
		text('.')
	)
);

describe('renderWebHtml', () => {
	it('renders the allowed nodes and marks', () => {
		expect(renderWebHtml(programme)).toBe(
			'<h2>Program</h2>' +
				'<ul><li><p>Lynforedrag</p></li><li><p><strong>Gløgg</strong> og pepperkaker</p></li></ul>' +
				'<p>Les mer på <a href="https://example.org" rel="noopener noreferrer">example.org</a>.</p>'
		);
	});

	it('renders italic, ordered lists, blockquotes, rules and images', () => {
		const input = doc(
			paragraph(text('viktig', [{ type: 'italic' }])),
			{ type: 'orderedList', content: [{ type: 'listItem', content: [paragraph(text('én'))] }] },
			{ type: 'blockquote', content: [paragraph(text('sitat'))] },
			{ type: 'horizontalRule' },
			{ type: 'image', attrs: { src: 'https://cdn.example.org/a.png', alt: 'Logo' } }
		);
		expect(renderWebHtml(input)).toBe(
			'<p><em>viktig</em></p><ol><li><p>én</p></li></ol><blockquote><p>sitat</p></blockquote><hr>' +
				'<img src="https://cdn.example.org/a.png" alt="Logo" loading="lazy">'
		);
	});

	it('escapes text so stored content can never inject HTML', () => {
		expect(renderWebHtml(doc(paragraph(text('<script>alert(1)</script> & "x"'))))).toBe(
			'<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>'
		);
	});

	it('drops links with unsafe schemes but keeps their text', () => {
		const html = renderWebHtml(
			doc(paragraph(text('klikk', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])))
		);
		expect(html).toBe('<p>klikk</p>');
	});

	it('allows mailto links and escapes quotes in attributes', () => {
		const html = renderWebHtml(
			doc(paragraph(text('mail', [{ type: 'link', attrs: { href: 'mailto:a@b.no?x="y"' } }])))
		);
		expect(html).toBe(
			'<p><a href="mailto:a@b.no?x=&quot;y&quot;" rel="noopener noreferrer">mail</a></p>'
		);
	});

	it('drops images with unsafe sources', () => {
		const input = doc({ type: 'image', attrs: { src: 'data:image/png;base64,AAAA', alt: 'x' } });
		expect(renderWebHtml(input)).toBe('');
	});

	it('maps heading levels to h2 and h3 only', () => {
		const input = doc(
			{ type: 'heading', attrs: { level: 1 }, content: [text('A')] },
			{ type: 'heading', attrs: { level: 4 }, content: [text('B')] }
		);
		expect(renderWebHtml(input)).toBe('<h2>A</h2><h3>B</h3>');
	});

	it('ignores unknown nodes, marks and attributes but keeps text', () => {
		const input = doc(
			{ type: 'iframe', attrs: { src: 'https://evil.example' } },
			{
				type: 'paragraph',
				attrs: { onclick: 'alert(1)' },
				content: [text('tekst', [{ type: 'strike' }])]
			},
			{ type: 'callout', content: [paragraph(text('inni'))] }
		);
		expect(renderWebHtml(input)).toBe('<p>tekst</p><p>inni</p>');
	});

	it('renders hard breaks as <br>', () => {
		expect(renderWebHtml(doc(paragraph(text('a'), { type: 'hardBreak' }, text('b'))))).toBe(
			'<p>a<br>b</p>'
		);
	});

	it('renders deeply nested documents without throwing, ignoring everything below the cap', () => {
		let node: unknown = paragraph(text('bunn'));
		for (let i = 0; i < 50; i++) node = { type: 'blockquote', content: [node] };
		const html = renderWebHtml(doc(node));
		expect(html.match(/<blockquote>/g)).toHaveLength(MAX_RICH_TEXT_DEPTH);
		expect(html).not.toContain('bunn');
	});

	it('returns an empty string for anything that is not a document', () => {
		expect(renderWebHtml(null)).toBe('');
		expect(renderWebHtml('x')).toBe('');
		expect(renderWebHtml({ type: 'doc', content: 'nope' })).toBe('');
	});
});

describe('toPlainText', () => {
	it('turns the document into readable plain text', () => {
		expect(toPlainText(programme)).toBe(
			'Program\n\n- Lynforedrag\n- Gløgg og pepperkaker\n\nLes mer på example.org.'
		);
	});

	it('numbers ordered lists and keeps rules and image alt text', () => {
		const input = doc(
			{
				type: 'orderedList',
				content: [
					{ type: 'listItem', content: [paragraph(text('én'))] },
					{ type: 'listItem', content: [paragraph(text('to'))] }
				]
			},
			{ type: 'horizontalRule' },
			{ type: 'image', attrs: { src: 'https://cdn.example.org/a.png', alt: 'Logo' } }
		);
		expect(toPlainText(input)).toBe('1. én\n2. to\n\n---\n\nLogo');
	});

	it('indents further paragraphs and nested lists under their list item', () => {
		const item = (...content: unknown[]) => ({ type: 'listItem', content });
		const bullets = (...items: unknown[]) => ({ type: 'bulletList', content: items });
		expect(
			toPlainText(doc(bullets(item(paragraph(text('first')), paragraph(text('second'))))))
		).toBe('- first\n  second');
		expect(
			toPlainText(
				doc(bullets(item(paragraph(text('parent')), bullets(item(paragraph(text('child')))))))
			)
		).toBe('- parent\n  - child');
	});

	it('turns hard breaks into newlines', () => {
		expect(toPlainText(doc(paragraph(text('a'), { type: 'hardBreak' }, text('b'))))).toBe('a\nb');
	});

	it('returns an empty string for anything that is not a document', () => {
		expect(toPlainText(undefined)).toBe('');
	});
});
