import { PDFArray, PDFDict, PDFName, PDFNumber, type PDFDocument } from 'pdf-lib';

export interface LinkRect {
	/** The destination the link names */
	name: string;
	pageIndex: number;
	/** The link's left and top edge, in PDF points from the page's lower left corner */
	left: number;
	top: number;
	width: number;
}

/** Every link of a PDF that jumps to a named destination, with where the link itself is drawn. */
export function linkRects(doc: PDFDocument): LinkRect[] {
	return doc.getPages().flatMap((page, pageIndex) => {
		const annots = doc.context.lookup(page.node.get(PDFName.of('Annots')));
		if (!(annots instanceof PDFArray)) return [];
		return annots.asArray().flatMap((ref) => {
			const annot = doc.context.lookup(ref, PDFDict);
			const dest = annot.get(PDFName.of('Dest'));
			if (!(dest instanceof PDFName)) return [];
			const [x1, y1, x2, y2] = annot
				.lookup(PDFName.of('Rect'), PDFArray)
				.asArray()
				.map((n) => (n as PDFNumber).asNumber());
			return [
				{ name: dest.decodeText(), pageIndex, left: Math.min(x1, x2), top: Math.max(y1, y2), width: Math.abs(x2 - x1) }
			];
		});
	});
}
