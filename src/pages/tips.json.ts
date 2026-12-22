import { getCollection } from 'astro:content';
import { categoryLabels } from '@/lib/categories';
import { commandHref, tipSourceLabel } from '@/lib/shell-docs';

export const prerender = true;

/** The tips with only the data that the home card shows. `name` is in `text`, and `href` is its page. */
export const homeTips = async () => (await getCollection('tips')).map(({ data: tip }) => ({
	text: tip.text,
	category: tip.category as string,
	source: tipSourceLabel(tip, categoryLabels[tip.category] ?? ''),
	availability: tip.availability,
	name: tip.commandName,
	href: tip.commandId && commandHref({ id: tip.commandId }),
	/** A command that operates without a change. The other tips copy their text. */
	copy: tip.exampleCopyable && tip.example,
}));

export type HomeTip = Awaited<ReturnType<typeof homeTips>>[number];

export async function GET() {
	return new Response(JSON.stringify(await homeTips()), {
		headers: {
			'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
			'Content-Type': 'application/json; charset=utf-8',
		},
	});
}
