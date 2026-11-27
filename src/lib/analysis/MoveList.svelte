<script lang="ts">
	import {
		isWhiteMove,
		moveNumber,
		sanToWords,
		type GameTree,
		type TreeNode
	} from '#lib/chess/tree.js';
	import type { Snippet } from 'svelte';

	/**
	 * The game as readable text: the main line with side lines in brackets and comments in italics.
	 * `version` changes whenever the tree is edited, so the list redraws.
	 */
	let {
		tree,
		currentId,
		version,
		onSelect,
		badge,
		emptyText = 'No moves yet.'
	}: {
		tree: GameTree;
		currentId: string;
		version: number;
		onSelect: (id: string) => void;
		badge?: Snippet<[TreeNode]>;
		emptyText?: string;
	} = $props();

	let listEl: HTMLDivElement;

	// Keep the current move in view as the player steps through the game. Only the list's own
	// scrolling box moves; the page itself never jumps.
	$effect(() => {
		void version;
		const el = listEl?.querySelector<HTMLElement>(`[data-id="${currentId}"]`);
		if (!el) return;
		let box: HTMLElement | null = listEl;
		while (box && box !== document.body) {
			const style = getComputedStyle(box);
			if (/(auto|scroll)/.test(style.overflowY) && box.scrollHeight > box.clientHeight) break;
			box = box.parentElement;
		}
		if (!box || box === document.body) return;
		const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
		if (top < box.scrollTop) box.scrollTop = top - 8;
		else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) {
			box.scrollTop = top + el.offsetHeight - box.clientHeight + 8;
		}
	});

	/** A line is the node and its main continuation; alternatives are drawn after the move they replace. */
	function line(start: TreeNode): TreeNode[] {
		const out = [start];
		let n = start;
		while (n.children[0]) {
			n = n.children[0];
			out.push(n);
		}
		return out;
	}
</script>

{#snippet move(node: TreeNode, showNumber: boolean)}
	<button
		type="button"
		class="move"
		class:current={node.id === currentId}
		data-id={node.id}
		aria-current={node.id === currentId ? 'step' : undefined}
		aria-label="{moveNumber(node)} {sanToWords(node.san ?? '')}"
		onclick={() => onSelect(node.id)}
	>
		{#if showNumber}<span class="num-label">{moveNumber(node)}</span>{/if}
		<span class="san">{node.san}</span>
		{#if badge}{@render badge(node)}{/if}
	</button>
	{#if node.comment}
		<span class="comment">{node.comment}</span>
	{/if}
{/snippet}

{#snippet sequence(nodes: TreeNode[], depth: number)}
	{#each nodes as node, i (node.id)}
		{@const prev = nodes[i - 1]}
		{@const parent = tree.parent(node.id)}
		{@const alternatives = parent && parent.children[0] === node ? parent.children.slice(1) : []}
		{@render move(
			node,
			isWhiteMove(node) ||
				i === 0 ||
				!!prev?.comment ||
				(prev && (tree.parent(prev.id)?.children.length ?? 0) > 1)
		)}
		{#each alternatives as alt (alt.id)}
			<span class="variation" class:deep={depth > 0}>
				{@render sequence(line(alt), depth + 1)}
			</span>
		{/each}
	{/each}
{/snippet}

<div class="moves" bind:this={listEl}>
	<!-- The tree is plain data, so the list is redrawn whenever its version changes. -->
	{#key version}
		{#if tree.root.children.length === 0}
			<p class="empty">{emptyText}</p>
		{:else}
			{#if tree.root.comment}<span class="comment">{tree.root.comment}</span>{/if}
			{@render sequence(line(tree.root.children[0]), 0)}
			{#each tree.root.children.slice(1) as alt (alt.id)}
				<span class="variation">{@render sequence(line(alt), 1)}</span>
			{/each}
		{/if}
	{/key}
</div>

<style>
	.moves {
		line-height: 1.9;
		overflow-y: auto;
		max-height: 100%;
		padding: var(--space-2);
	}

	.move {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 32px;
		padding: 0 6px;
		margin: 1px 0;
		border: 0;
		border-radius: 4px;
		background: none;
		color: var(--text);
		font-weight: 500;
		cursor: pointer;
		font-variant-numeric: tabular-nums;
	}

	.move:hover {
		background: var(--surface-hover);
	}

	.move.current {
		background: var(--action);
		color: var(--action-text);
	}

	.num-label {
		color: var(--text-muted);
		font-weight: 400;
	}

	.move.current .num-label {
		color: inherit;
	}

	.comment {
		display: inline;
		margin: 0 6px;
		color: var(--text-muted);
		font-style: italic;
	}

	.variation {
		display: block;
		margin: 2px 0 4px 12px;
		padding-left: 10px;
		border-left: 2px solid var(--divider);
		font-size: var(--text-sm);
	}

	.variation.deep {
		margin-left: 8px;
	}

	.empty {
		color: var(--text-muted);
		padding: var(--space-3);
		line-height: 1.5;
	}
</style>
