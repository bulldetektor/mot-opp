<script lang="ts">
	import type { Editor } from '@tiptap/core';
	import { onMount, untrack } from 'svelte';
	import { SAFE_LINK } from '#shared/rich-text/render.ts';

	// Tiptap editor for a meeting description. Configured to produce exactly what the
	// server sanitiser keeps (shared/rich-text/sanitize.ts): paragraphs, headings 2–3,
	// bullet and ordered lists, blockquote, horizontal rule, hard break, bold, italic and
	// http(s)/mailto links. The JSON goes into a hidden input named `name`. Tiptap is
	// loaded in the browser only, so it stays out of the server bundle.

	let {
		name,
		value,
		labelledby,
		describedby
	}: { name: string; value: string; labelledby?: string; describedby?: string } = $props();

	let element: HTMLDivElement;
	let editor = $state.raw<Editor | null>(null);
	let json = $state(untrack(() => value));
	// Bumped on every transaction so the toolbar's pressed states follow the selection.
	let revision = $state(0);

	function parse(raw: string): object | undefined {
		try {
			const doc: unknown = JSON.parse(raw);
			return typeof doc === 'object' && doc !== null ? doc : undefined;
		} catch {
			return undefined;
		}
	}

	onMount(() => {
		let instance: Editor | undefined;
		let destroyed = false;
		void Promise.all([import('@tiptap/core'), import('@tiptap/starter-kit')]).then(
			([{ Editor }, { default: StarterKit }]) => {
				if (destroyed) return;
				instance = create(Editor, StarterKit);
				editor = instance;
			}
		);
		return () => {
			destroyed = true;
			instance?.destroy();
		};
	});

	// Keep the error reference up to date after a refused submit.
	$effect(() => {
		const dom = editor?.view.dom;
		if (!dom) return;
		if (describedby) dom.setAttribute('aria-describedby', describedby);
		else dom.removeAttribute('aria-describedby');
	});

	function create(
		Editor: typeof import('@tiptap/core').Editor,
		StarterKit: typeof import('@tiptap/starter-kit').default
	): Editor {
		return new Editor({
			element,
			extensions: [
				StarterKit.configure({
					heading: { levels: [2, 3] },
					code: false,
					codeBlock: false,
					strike: false,
					underline: false,
					link: {
						openOnClick: false,
						defaultProtocol: 'https',
						// Only http, https and mailto, the same as the sanitiser and the renderer.
						isAllowedUri: (url) => SAFE_LINK.test(url),
						HTMLAttributes: { target: null, rel: 'noopener noreferrer' }
					}
				})
			],
			content: parse(untrack(() => value)),
			editorProps: {
				attributes: {
					role: 'textbox',
					'aria-multiline': 'true',
					...(labelledby ? { 'aria-labelledby': labelledby } : {}),
					class: 'rich-text min-h-48 px-4 py-3 focus:outline-none'
				}
			},
			onCreate: ({ editor }) => {
				json = JSON.stringify(editor.getJSON());
			},
			onUpdate: ({ editor }) => {
				json = JSON.stringify(editor.getJSON());
			},
			onTransaction: () => {
				revision += 1;
			}
		});
	}

	function isActive(name: string, attrs?: Record<string, unknown>): boolean {
		void revision;
		return editor?.isActive(name, attrs) ?? false;
	}

	function editLink() {
		if (!editor) return;
		const previous = (editor.getAttributes('link').href as string | undefined) ?? '';
		const url = window.prompt('Lenke (https://… eller mailto:…). Tom fjerner lenken.', previous);
		if (url === null) return;
		const href = url.trim();
		if (href === '') {
			editor.chain().focus().extendMarkRange('link').unsetLink().run();
		} else if (SAFE_LINK.test(href)) {
			editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
		} else {
			window.alert('Lenken må starte med http://, https:// eller mailto:.');
		}
	}

	// A toolbar click must not move focus out of the editor: Tiptap's focus() gives it
	// back only on the next animation frame, and keys typed before that go to the
	// button and are lost (and the selection the mark applies to can change).
	function keepEditorFocus(event: MouseEvent) {
		event.preventDefault();
	}

	type Tool = { label: string; text: string; active?: () => boolean; run: () => void };

	const tools: Tool[] = [
		{
			label: 'Fet',
			text: 'B',
			active: () => isActive('bold'),
			run: () => editor?.chain().focus().toggleBold().run()
		},
		{
			label: 'Kursiv',
			text: 'I',
			active: () => isActive('italic'),
			run: () => editor?.chain().focus().toggleItalic().run()
		},
		{
			label: 'Overskrift 2',
			text: 'H2',
			active: () => isActive('heading', { level: 2 }),
			run: () => editor?.chain().focus().toggleHeading({ level: 2 }).run()
		},
		{
			label: 'Overskrift 3',
			text: 'H3',
			active: () => isActive('heading', { level: 3 }),
			run: () => editor?.chain().focus().toggleHeading({ level: 3 }).run()
		},
		{
			label: 'Punktliste',
			text: '•',
			active: () => isActive('bulletList'),
			run: () => editor?.chain().focus().toggleBulletList().run()
		},
		{
			label: 'Nummerert liste',
			text: '1.',
			active: () => isActive('orderedList'),
			run: () => editor?.chain().focus().toggleOrderedList().run()
		},
		{
			label: 'Sitat',
			text: '❝',
			active: () => isActive('blockquote'),
			run: () => editor?.chain().focus().toggleBlockquote().run()
		},
		{
			label: 'Skillelinje',
			text: '―',
			run: () => editor?.chain().focus().setHorizontalRule().run()
		},
		{ label: 'Lenke', text: 'Lenke', active: () => isActive('link'), run: editLink }
	];
</script>

<div class="rounded-card border border-line bg-surface">
	<div
		role="toolbar"
		aria-label="Formatering"
		class="flex flex-wrap gap-1 border-b border-line px-2 py-1"
	>
		{#each tools as tool (tool.label)}
			<button
				type="button"
				aria-label={tool.label}
				title={tool.label}
				aria-pressed={tool.active ? tool.active() : undefined}
				disabled={!editor}
				onmousedown={keepEditorFocus}
				onclick={tool.run}
				class="min-w-9 cursor-pointer rounded px-2 py-1 text-sm font-semibold text-ink hover:bg-line/50 disabled:cursor-default disabled:opacity-50 aria-pressed:bg-accent aria-pressed:text-on-accent"
			>
				{tool.text}
			</button>
		{/each}
	</div>
	<div bind:this={element}></div>
</div>
<input type="hidden" {name} value={json} />
