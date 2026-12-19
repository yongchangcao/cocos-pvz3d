/**
 * 游戏全局配置：网格尺寸、植物/僵尸数值、波次表。
 * 所有平衡性数值集中在这里，方便调参。
 * 适用 Cocos Creator 3.x
 */

/** 草坪行数 / 列数 */
export const ROWS = 5;
export const COLS = 9;
/** 单格边长（世界单位） */
export const CELL = 1.35;

export const LAWN_W = COLS * CELL;
export const LAWN_D = ROWS * CELL;
/** 草坪左边界（僵尸越过此线即失败） */
export const LAWN_LEFT = -LAWN_W / 2;
export const LAWN_RIGHT = LAWN_W / 2;
/** z 轴：越小越靠里（屏幕上方），越大越靠外（屏幕下方） */
export const LAWN_BACK = -LAWN_D / 2;
export const LAWN_FRONT = LAWN_D / 2;

/** 僵尸出生 x */
export const SPAWN_X = LAWN_RIGHT + 2.2;
/** 失败判定线 */
export const LOSE_X = LAWN_LEFT - 0.9;

/** 初始阳光 */
export const START_SUN = 175;
/** 阳光自动掉落间隔（秒） */
export const SKY_SUN_INTERVAL = 5;
/** 单个阳光价值 */
export const SUN_VALUE = 25;

export enum PlantKind {
    Sunflower = 0,
    Peashooter = 1,
    Wallnut = 2,
    Bomb = 3,
}

export enum ZombieKind {
    Basic = 0,
    Conehead = 1,
    Buckethead = 2,
}

export interface PlantDef {
    key: string;
    name: string;
    desc: string;
    cost: number;
    cooldown: number;
    hp: number;
    /** 向日葵产阳光 / 豌豆射手开火的间隔；坚果墙/炸弹为 0 */
    interval: number;
    color: [number, number, number];
    /** 炸弹专用：引信秒数 */
    fuse?: number;
    /** 炸弹专用：爆炸半径（世界单位） */
    blastRadius?: number;
    /** 炸弹专用：爆炸中心伤害 */
    blastDamage?: number;
}

export const PLANT_DEFS: PlantDef[] = [
    {
        key: 'sunflower', name: '向日葵', desc: '每 5 秒产出 25 阳光',
        cost: 50, cooldown: 5, hp: 70, interval: 5, color: [255, 208, 56],
    },
    {
        key: 'peashooter', name: '豌豆射手', desc: '向本行僵尸发射豌豆',
        cost: 60, cooldown: 5, hp: 80, interval: 1.35, color: [78, 186, 82],
    },
    {
        key: 'wallnut', name: '坚果墙', desc: '高血量，挡住僵尸',
        cost: 50, cooldown: 12, hp: 800, interval: 0, color: [168, 112, 64],
    },
    {
        key: 'bomb', name: '樱桃炸弹', desc: '短暂引信后爆炸，范围伤害',
        cost: 125, cooldown: 20, hp: 9999, interval: 0, color: [222, 52, 48],
        fuse: 0.9, blastRadius: 2.6, blastDamage: 450,
    },
];

export interface ZombieDef {
    key: string;
    name: string;
    hp: number;
    speed: number;
    /** 每秒对植物造成的伤害 */
    dps: number;
    color: [number, number, number];
    scale: number;
}

export const ZOMBIE_DEFS: ZombieDef[] = [
    { key: 'basic', name: '普通僵尸', hp: 80, speed: 0.40, dps: 80, color: [122, 146, 110], scale: 1 },
    { key: 'cone', name: '路障僵尸', hp: 160, speed: 0.36, dps: 85, color: [122, 146, 110], scale: 1.02 },
    { key: 'bucket', name: '铁桶僵尸', hp: 260, speed: 0.32, dps: 90, color: [110, 132, 104], scale: 1.05 },
];

/** 豌豆 */
export const PEA_SPEED = 9;
export const PEA_DAMAGE = 22;

/** 一波中某一类僵尸的生成描述 */
export interface WaveEntry {
    kind: ZombieKind;
    count: number;
    /** 同批生成间隔 */
    gap: number;
    /** 起始行；-1 表示随机 */
    row: number;
}

export interface WaveDef {
    /** 该波开始时间（秒，从游戏开始计） */
    time: number;
    entries: WaveEntry[];
}

/** 8 波，节奏由缓到急，最后一波是混合大波 */
export const WAVES: WaveDef[] = [
    { time: 14, entries: [{ kind: ZombieKind.Basic, count: 2, gap: 3.0, row: -1 }] },
    { time: 38, entries: [{ kind: ZombieKind.Basic, count: 3, gap: 2.6, row: -1 }] },
    { time: 64, entries: [
        { kind: ZombieKind.Basic, count: 3, gap: 2.2, row: -1 },
        { kind: ZombieKind.Conehead, count: 1, gap: 1.0, row: 2 },
    ] },
    { time: 90, entries: [
        { kind: ZombieKind.Basic, count: 4, gap: 2.0, row: -1 },
        { kind: ZombieKind.Conehead, count: 2, gap: 3.0, row: -1 },
    ] },
    { time: 118, entries: [
        { kind: ZombieKind.Conehead, count: 3, gap: 2.2, row: -1 },
        { kind: ZombieKind.Buckethead, count: 1, gap: 1.0, row: 0 },
    ] },
    { time: 146, entries: [
        { kind: ZombieKind.Basic, count: 5, gap: 1.6, row: -1 },
        { kind: ZombieKind.Conehead, count: 2, gap: 2.4, row: -1 },
    ] },
    { time: 176, entries: [
        { kind: ZombieKind.Conehead, count: 3, gap: 1.8, row: -1 },
        { kind: ZombieKind.Buckethead, count: 2, gap: 2.6, row: -1 },
    ] },
    { time: 208, entries: [
        { kind: ZombieKind.Basic, count: 4, gap: 1.2, row: -1 },
        { kind: ZombieKind.Conehead, count: 4, gap: 1.6, row: -1 },
        { kind: ZombieKind.Buckethead, count: 4, gap: 2.0, row: -1 },
    ] },
];

/** 把行号转换为世界 z 坐标 */
export function rowToZ(row: number): number {
    return LAWN_BACK + CELL * (row + 0.5);
}

/** 把列号转换为世界 x 坐标 */
export function colToX(col: number): number {
    return LAWN_LEFT + CELL * (col + 0.5);
}

/** 世界坐标转行列，落在草坪外返回 null */
export function worldToCell(x: number, z: number): { row: number; col: number } | null {
    if (x < LAWN_LEFT || x >= LAWN_RIGHT || z < LAWN_BACK || z >= LAWN_FRONT) return null;
    const col = Math.floor((x - LAWN_LEFT) / CELL);
    const row = Math.floor((z - LAWN_BACK) / CELL);
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return null;
    return { row, col };
}
