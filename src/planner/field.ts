/**
 * Field image calibration. Coordinates follow PathPlanner/WPILib: meters, origin at the blue-alliance wall's
 * bottom-left corner, +x toward red, +y up. Image positions are fractions (0–1) of the image, y growing down.
 */
export interface FieldSize { comprimento_m: number; largura_m: number }

/** PathPlanner's 2026 field. */
export const DEFAULT_FIELD: FieldSize = { comprimento_m: 16.541, largura_m: 8.069 }

/** A: the blue side's bottom-left corner, field (0, 0). B: the red side's top-right corner, field (length, width). */
export interface Calibration { ax: number; ay: number; bx: number; by: number }

const MIN_SPAN = 0.02

export function calibrationError(c: Calibration): string | null {
  if (Math.abs(c.bx - c.ax) < MIN_SPAN || Math.abs(c.by - c.ay) < MIN_SPAN) {
    return 'Os dois cantos precisam ser diferentes na horizontal e na vertical.'
  }
  return null
}

export function toMeters(c: Calibration, field: FieldSize, fx: number, fy: number): { x: number; y: number } {
  return {
    x: ((fx - c.ax) / (c.bx - c.ax)) * field.comprimento_m,
    y: ((fy - c.ay) / (c.by - c.ay)) * field.largura_m,
  }
}

export function toImage(c: Calibration, field: FieldSize, x: number, y: number): { fx: number; fy: number } {
  return {
    fx: c.ax + (x / field.comprimento_m) * (c.bx - c.ax),
    fy: c.ay + (y / field.largura_m) * (c.by - c.ay),
  }
}

export const FIELD_PRESETS: (FieldSize & { key: string; label: string })[] = [
  { key: '2026', label: 'REBUILT 2026', ...DEFAULT_FIELD },
  { key: '2025', label: 'REEFSCAPE 2025', comprimento_m: 17.548, largura_m: 8.052 },
]

/**
 * Calibration from the image's scale, as PathPlanner configures a field: `ppm` pixels per meter in the original
 * image and a `margin` (m) around the field on every side.
 */
export function calibrationFromScale(ppm: number, margin: number, field: FieldSize, origW: number, origH: number): Calibration {
  const m = margin * ppm
  return {
    ax: m / origW,
    ay: 1 - m / origH,
    bx: (m + field.comprimento_m * ppm) / origW,
    by: 1 - (m + field.largura_m * ppm) / origH,
  }
}
