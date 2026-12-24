import { describe, expect, it } from 'vitest';
import { compareIcelandic } from './icelandicOrder';

const sorted = (words: string[]) => [...words].sort(compareIcelandic);

describe('compareIcelandic', () => {
	it('puts the letters in the order of the Icelandic alphabet', () => {
		const alphabet = [...'AÁBCDÐEÉFGHIÍJKLMNOÓPQRSTUÚVWXYÝZÞÆÖ'];
		expect(sorted([...alphabet].reverse())).toEqual(alphabet);
	});

	it('puts every word on á after every word on a', () => {
		expect(sorted(['áhorfendajón', 'atóm', 'álagningarhvarf', 'aldehýð'])).toEqual([
			'aldehýð',
			'atóm',
			'áhorfendajón',
			'álagningarhvarf'
		]);
	});

	it('tells the letters apart inside a word too', () => {
		expect(sorted(['möl', 'mól', 'moli', 'mýs', 'mysa'])).toEqual(['moli', 'mól', 'mysa', 'mýs', 'möl']);
	});

	it('takes no notice of case', () => {
		expect(sorted(['basi', 'Avogadrosartala', 'aukaskammtatala', 'Bohr'])).toEqual([
			'aukaskammtatala',
			'Avogadrosartala',
			'basi',
			'Bohr'
		]);
	});

	it('puts a word before the longer words that begin with it', () => {
		expect(sorted(['sýrustig', 'sýra-basa', 'sýra og basi', 'sýra'])).toEqual([
			'sýra',
			'sýra og basi',
			'sýra-basa',
			'sýrustig'
		]);
	});

	it('puts foreign letters where Icelandic does: ø with ö, ä with æ, â with a', () => {
		expect(sorted(['Brønsted', 'brýnt', 'Bräcke', 'bræðsla', 'Brâ', 'brú'])).toEqual([
			'Brâ',
			'brú',
			'brýnt',
			'Bräcke',
			'bræðsla',
			'Brønsted'
		]);
	});

	it('puts Greek letters last', () => {
		expect(sorted(['σ-tengi', 'örvun', 'π-tengi', 'afoxun'])).toEqual(['afoxun', 'örvun', 'π-tengi', 'σ-tengi']);
	});
});
