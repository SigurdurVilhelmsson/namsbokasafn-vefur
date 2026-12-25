import { describe, it, expect } from 'vitest';
import { wrapExampleQuestions } from './printContent';

const title = (text: string) => `<p class="para-title"><strong>${text}</strong></p>`;
const answer = (text: string) =>
	`<aside id="a" class="note note-default check-knowledge-answer"><h4>Svar:</h4><p>${text}</p></aside>`;
const example = (...parts: string[]) => `<aside class="example"><p>Dæmi</p>${parts.join('')}</aside>`;

/** The text of each block that the print page keeps on one page as a question */
function questions(html: string): string[] {
	const host = document.createElement('div');
	host.innerHTML = wrapExampleQuestions(html);
	return [...host.querySelectorAll('aside.example > div.check-knowledge')].map((el) => el.textContent!);
}

describe('wrapExampleQuestions', () => {
	it("puts the question that ends an example in one block with its title and answer, without the solution", () => {
		const html = example(title('Lausn'), '<p>Lausnin.</p>', title('Prófaðu þekkingu þína'), '<p>Spurning?</p>', answer('42'));
		expect(questions(html)).toEqual(['Prófaðu þekkingu þínaSpurning?Svar:42']);
	});

	it('does not depend on what the title says', () => {
		expect(questions(example(title('Lausn'), title('Kannaðu'), answer('42')))).toEqual(['KannaðuSvar:42']);
	});

	it('gives each question of an example its own block', () => {
		const html = example(title('Lausn'), title('Fyrri'), answer('1'), title('Seinni'), answer('2'));
		expect(questions(html)).toEqual(['FyrriSvar:1', 'SeinniSvar:2']);
	});

	it('ends the block after an answer that holds a note', () => {
		const html = example(title('Spurt'), answer('<aside class="note"><p>Athugið</p></aside>'), '<p>Eftirmáli</p>');
		expect(questions(html)).toEqual(['SpurtSvar:Athugið']);
	});

	it("does not take one example's solution for the next one's question", () => {
		expect(questions(example(title('Lausn')) + example(answer('42')))).toEqual([]);
	});

	it('leaves an example without a question as it is', () => {
		const html = example(title('Lausn'), '<p>Lausnin.</p>');
		expect(wrapExampleQuestions(html)).toBe(html);
	});
});
