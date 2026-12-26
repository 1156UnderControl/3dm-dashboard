/** Drive motors and swerve modules, and the speed and acceleration they give the robot. */
export interface Motor { key: string; label: string; freeRpm: number; stallTorque: number; stallCurrent: number }

/** 12 V constants, as in WPILib's DCMotor (and PathPlanner). */
export const MOTORS: Motor[] = [
  { key: 'krakenX60', label: 'Kraken X60', freeRpm: 6000, stallTorque: 7.09, stallCurrent: 366 },
  { key: 'krakenX60FOC', label: 'Kraken X60 (FOC)', freeRpm: 5800, stallTorque: 9.37, stallCurrent: 483 },
  { key: 'krakenX44', label: 'Kraken X44', freeRpm: 7530, stallTorque: 4.05, stallCurrent: 275 },
  { key: 'falcon500', label: 'Falcon 500', freeRpm: 6380, stallTorque: 4.69, stallCurrent: 257 },
  { key: 'falcon500FOC', label: 'Falcon 500 (FOC)', freeRpm: 6080, stallTorque: 5.84, stallCurrent: 304 },
  { key: 'vortex', label: 'NEO Vortex', freeRpm: 6784, stallTorque: 3.6, stallCurrent: 211 },
  { key: 'NEO', label: 'NEO', freeRpm: 5676, stallTorque: 2.6, stallCurrent: 105 },
]

export interface ModulePreset { key: string; label: string; reducao: number }

const sds = (key: string, name: string, reducao: number): ModulePreset =>
  ({ key, label: `${name} (${String(reducao).replace('.', ',')}:1)`, reducao })

/** Swerve Drive Specialties drive reductions. */
export const MODULE_PRESETS: ModulePreset[] = [
  sds('mk4-l1', 'MK4 L1', 8.14), sds('mk4-l2', 'MK4 L2', 6.75), sds('mk4-l3', 'MK4 L3', 6.12), sds('mk4-l4', 'MK4 L4', 5.14),
  sds('mk4i-l1', 'MK4i L1', 8.14), sds('mk4i-l2', 'MK4i L2', 6.75), sds('mk4i-l3', 'MK4i L3', 6.12),
  sds('mk4n-l1p', 'MK4n L1+', 7.13), sds('mk4n-l2p', 'MK4n L2+', 5.9), sds('mk4n-l3p', 'MK4n L3+', 5.36),
]

export interface RobotConfig {
  massa_kg: number
  /** Robot size with bumpers. */
  largura_m: number
  comprimento_m: number
  /** Wheel coefficient of friction. */
  cof: number
  /** Drive motor current limit (A). */
  corrente_a: number
  /** Share of the motor's speed and torque that reaches the floor (0–1). */
  eficiencia: number
}

export const DEFAULT_ROBOT: RobotConfig = { massa_kg: 65, largura_m: 0.9, comprimento_m: 0.9, cof: 1.2, corrente_a: 60, eficiencia: 0.9 }

export interface ModuleConfig { nome: string; motor: string; reducao: number; roda_pol: number }

/** What a new module starts as, and what estimates use while the team has listed none. */
export const DEFAULT_MODULE: ModuleConfig & { preset: string } = { nome: 'MK4i L2', preset: 'mk4i-l2', motor: 'krakenX60', reducao: 6.75, roda_pol: 4 }

export interface Limits {
  /** Wheel speed at the motor's free speed (m/s). */
  freeSpeed: number
  /** Top speed after losses (m/s). */
  maxSpeed: number
  /** Acceleration from rest (m/s²). */
  maxAccel: number
  /** Acceleration available at speed v (m/s²): motor torque falls with speed, capped by the current limit and wheel grip. */
  accelAt: (v: number) => number
}

const G = 9.81
const DRIVE_MOTORS = 4
const ok = (n: number) => Number.isFinite(n) && n > 0

export function moduleLimits(m: ModuleConfig, robot: RobotConfig): Limits | null {
  const motor = MOTORS.find((x) => x.key === m.motor)
  const r = (m.roda_pol * 0.0254) / 2
  if (!motor || ![m.reducao, r, robot.massa_kg, robot.cof, robot.corrente_a, robot.eficiencia].every(ok) || robot.eficiencia > 1) return null
  const freeSpeed = ((motor.freeRpm / 60) * 2 * Math.PI / m.reducao) * r
  const kT = motor.stallTorque / motor.stallCurrent
  const grip = robot.cof * G
  const accelAt = (v: number) => {
    const torque = Math.min(motor.stallTorque * (1 - v / freeSpeed), kT * robot.corrente_a)
    if (torque <= 0) return 0
    const force = (DRIVE_MOTORS * torque * m.reducao * robot.eficiencia) / r
    return Math.min(force / robot.massa_kg, grip)
  }
  return { freeSpeed, maxSpeed: freeSpeed * robot.eficiencia, maxAccel: accelAt(0), accelAt }
}
