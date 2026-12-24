/** Draws an SVG into a pdfkit document. */
export function drawSvg(
	doc: PDFKit.PDFDocument,
	svg: string,
	x: number,
	y: number,
	options: {
		width: number
		height: number
		assumePt: boolean
		preserveAspectRatio: string
		fontCallback: () => string
		imageCallback: (link: string) => string
		warningCallback: (warning: string) => void
	},
): void
