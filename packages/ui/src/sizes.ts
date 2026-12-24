/**
 * Child-facing sizes from docs/research/screen-and-lesson-design.md. A younger child needs bigger
 * targets and text: K1 (3 to 4) 96 px targets and 24 px text, K2 80 and 22, K3 64 and 20, with at
 * least 24 px between targets at every level. The grade levels step down a little as children's
 * pointing and reading grow, but never below 48 px targets and 16 px text: G1 60 and 20, G2 56 and
 * 18, G3 52 and 18, G4 and G5 48 and 16.
 */
export type ChildLevel = "k1" | "k2" | "k3" | "g1" | "g2" | "g3" | "g4" | "g5" | "g6" | "g7" | "g8"

export const TAP_PX: Readonly<Record<ChildLevel, number>> = {
	k1: 96,
	k2: 80,
	k3: 64,
	g1: 60,
	g2: 56,
	g3: 52,
	g4: 48,
	g5: 48,
	g6: 48,
	g7: 48,
	g8: 48,
}
export const CHILD_FONT_PX: Readonly<Record<ChildLevel, number>> = {
	k1: 24,
	k2: 22,
	k3: 20,
	g1: 20,
	g2: 18,
	g3: 18,
	g4: 16,
	g5: 16,
	g6: 16,
	g7: 16,
	g8: 16,
}
export const CHILD_GAP_PX = 24

/** The CSS custom properties the child screens size themselves from. */
export function childVars(
	level: ChildLevel,
): Record<"--tap" | "--child-font" | "--child-gap", string> {
	return {
		"--tap": `${TAP_PX[level]}px`,
		"--child-font": `${CHILD_FONT_PX[level]}px`,
		"--child-gap": `${CHILD_GAP_PX}px`,
	}
}
