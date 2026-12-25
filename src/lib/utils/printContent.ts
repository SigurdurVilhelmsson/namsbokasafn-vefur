/**
 * Shared HTML transforms for the print pipeline (chapter + appendix loaders).
 */

/** Extract the `<article>` (or `<body>` fallback) from a rendered content HTML string. */
export function extractArticle(html: string): string {
	const article = html.match(/<article[^>]*>[\s\S]*?<\/article>/);
	if (article) return article[0];
	const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/);
	return body ? body[1] : html;
}

/**
 * Tag machine-translated (unreviewed) content so print.css renders a
 * "Vélþýtt efni" watermark behind it. Adds the `mt-content` class to the first
 * `<article>` (keeping it the direct child, so the section page-break rule still
 * applies — a wrapper div would defeat `article.cnx-module:first-of-type`).
 */
export function markMachineTranslated(articleHtml: string, reviewed: boolean): string {
	if (reviewed) return articleHtml;
	return articleHtml.replace(/(<article\b[^>]*\bclass=")/i, '$1mt-content ');
}

/**
 * Puts each question that ends an example ('Prófaðu þekkingu þína') in a `div.check-knowledge`, from
 * its title to its answer, so print.css can keep it on one page and let a page end before it.
 * efni writes the title, the question and the answer as children of the example, beside the problem
 * and the solution. The solution's title ('Lausn') is the same `p.para-title`, and only the answer
 * has a class of its own, so a question starts at the last title before its answer.
 */
export function wrapExampleQuestions(html: string): string {
	// The asides open at each point: the last title in each, and where the question starts that it answers
	const open: { example: boolean; title?: number; answers?: number }[] = [];
	const inserts = new Map<number, string>();
	const insert = (at: number, tag: string) => inserts.set(at, (inserts.get(at) ?? '') + tag);
	for (const { 0: tag, 1: name, index } of html.matchAll(/<(\/?aside|p)\b[^>]*>/gi)) {
		const parent = open.at(-1);
		if (name === 'p') {
			if (parent && hasClass(tag, 'para-title')) parent.title = index;
		} else if (name === 'aside') {
			const answers = parent?.example && hasClass(tag, 'check-knowledge-answer') ? parent.title : undefined;
			if (answers !== undefined) parent!.title = undefined;
			open.push({ example: hasClass(tag, 'example'), answers });
		} else {
			const answers = open.pop()?.answers;
			if (answers === undefined) continue;
			insert(answers, '<div class="check-knowledge">');
			insert(index + tag.length, '</div>'); // where the next question may start
		}
	}
	let wrapped = '';
	let from = 0;
	for (const [at, tags] of inserts) {
		wrapped += html.slice(from, at) + tags;
		from = at;
	}
	return wrapped + html.slice(from);
}

const attrPatterns = new Map<string, RegExp>();

/**
 * An attribute's value from a start tag (or its attribute string), as written in the
 * markup (entities not decoded). Anchored on whitespace, so `id` never matches inside
 * `data-exercise-id`, nor `href` inside `xlink:href`.
 */
export function readAttr(attrs: string, name: string): string | undefined {
	let re = attrPatterns.get(name);
	if (!re) {
		re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
		attrPatterns.set(name, re);
	}
	const m = re.exec(attrs);
	return m ? (m[1] ?? m[2]) : undefined;
}

/** Whether a start tag (or its attribute string) carries the class `cls`. */
export function hasClass(attrs: string, cls: string): boolean {
	return (readAttr(attrs, 'class') ?? '').split(/\s+/).includes(cls);
}
