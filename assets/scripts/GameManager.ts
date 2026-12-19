/**
 * 游戏主控：阳光经济、种植、波次调度、实体更新、点击交互、胜负判定。
 * 由 GameBootstrap 创建并驱动 update。
 */

import { Camera, EventTouch, geometry, Node, Vec3 } from 'cc';
import {
    COLS, ROWS, START_SUN, SKY_SUN_INTERVAL, SPAWN_X,
    PLANT_DEFS, PlantKind, WAVES, ZombieKind,
    colToX, rowToZ, worldToCell,
} from './GameConfig';
import type { GameContext } from './GameContext';
import { ModelFactory } from './ModelFactory';
import { Plant } from './entities/Plant';
import { Projectile } from './entities/Projectile';
import { Sun } from './entities/Sun';
import { Zombie } from './entities/Zombie';
import { GameUI } from './ui/GameUI';

export class GameManager implements GameContext {
    private readonly root: Node;
    private readonly canvas: Node;
    private readonly cam3d: Camera | null;
    private readonly ui: GameUI;

    private readonly plants: (Plant | null)[][] = [];
    private readonly zombies: Zombie[] = [];
    private readonly peas: Projectile[] = [];
    private readonly suns: Sun[] = [];
    /** 爆炸特效：节点 + 剩余存活时间 */
    private readonly blasts: { node: Node; life: number }[] = [];

    private sun = START_SUN;
    private selected: PlantKind | null = null;
    private readonly cooldowns: number[] = PLANT_DEFS.map(() => 0);

    private elapsed = 0;
    private skySunTimer = 0;
    private waveIndex = 0;
    private pending: { kind: ZombieKind; row: number; at: number }[] = [];

    private over = false;
    private readonly ray = new geometry.Ray();
    private highlight: Node | null = null;

    constructor(root: Node, canvas: Node, cam3d: Camera | null) {
        this.root = root;
        this.canvas = canvas;
        this.cam3d = cam3d;

        for (let r = 0; r < ROWS; r++) this.plants.push(new Array(COLS).fill(null));

        this.root.addChild(ModelFactory.createLawn());

        this.highlight = ModelFactory.createCellHighlight();
        this.highlight.active = false;
        this.root.addChild(this.highlight);

        this.ui = new GameUI(canvas,
            (kind) => this.selectPlant(kind),
            () => { /* 重开由 UI 内部 loadScene 处理 */ });

        this.canvas.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.canvas.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.ui.updateState(this.sun, 0, this.cooldowns, null);
    }

    // ---------- 交互 ----------

    private selectPlant(kind: PlantKind): void {
        this.selected = this.selected === kind ? null : kind;
        if (this.selected === null && this.highlight) this.highlight.active = false;
    }

    private screenToGround(x: number, y: number): Vec3 | null {
        if (!this.cam3d) return null;
        this.cam3d.screenPointToRay(x, y, this.ray);
        const d = this.ray.d;
        if (Math.abs(d.y) < 1e-5) return null;
        const t = -this.ray.o.y / d.y;
        if (t <= 0) return null;
        return new Vec3(this.ray.o.x + d.x * t, 0, this.ray.o.z + d.z * t);
    }

    private onTouchMove(e: EventTouch): void {
        if (this.over || this.selected === null || !this.highlight) return;
        const p = this.screenToGround(e.getLocationX(), e.getLocationY());
        if (!p) return;
        const cell = worldToCell(p.x, p.z);
        if (cell) {
            this.highlight.active = true;
            this.highlight.setPosition(colToX(cell.col), 0, rowToZ(cell.row));
        } else {
            this.highlight.active = false;
        }
    }

    private onTouchEnd(e: EventTouch): void {
        if (this.over) return;
        const sx = e.getLocationX();
        const sy = e.getLocationY();

        // 先判阳光：射线到球心的最短距离
        if (this.cam3d) {
            this.cam3d.screenPointToRay(sx, sy, this.ray);
            for (const s of this.suns) {
                if (s.dead) continue;
                const cy = (s.node.position as Vec3).y;
                const vx = s.x - this.ray.o.x;
                const vy = cy - this.ray.o.y;
                const vz = s.z - this.ray.o.z;
                const t = vx * this.ray.d.x + vy * this.ray.d.y + vz * this.ray.d.z;
                if (t < 0) continue;
                const px = this.ray.o.x + this.ray.d.x * t;
                const py = this.ray.o.y + this.ray.d.y * t;
                const pz = this.ray.o.z + this.ray.d.z * t;
                const dist2 = (px - s.x) ** 2 + (py - cy) ** 2 + (pz - s.z) ** 2;
                if (dist2 < 0.5 * 0.5) {
                    this.sun += s.value;
                    s.dead = true;
                    return;
                }
            }
        }

        // 再判种植格子
        const ground = this.screenToGround(sx, sy);
        if (!ground) return;
        const cell = worldToCell(ground.x, ground.z);
        if (cell) this.tryPlant(cell.row, cell.col);
    }

    private tryPlant(row: number, col: number): void {
        if (this.selected === null) return;
        const kind = this.selected;
        const def = PLANT_DEFS[kind];

        // 明确反馈：格子被占 / 冷却中 / 阳光不足，避免"点了没反应"的错觉
        if (this.plants[row][col]) {
            this.ui.flashHint('这个格子已经有植物了');
            return;
        }
        if (this.cooldowns[kind] > 0) {
            this.ui.flashHint(`${def.name}冷却中，还需 ${this.cooldowns[kind].toFixed(1)} 秒`);
            return;
        }
        if (this.sun < def.cost) {
            this.ui.flashHint(`阳光不足，还差 ${Math.ceil(def.cost - this.sun)}`);
            return;
        }

        this.sun -= def.cost;
        this.cooldowns[kind] = def.cooldown;

        const x = colToX(col), z = rowToZ(row);
        const node = ModelFactory.createPlant(kind);
        node.setPosition(x, 0, z);
        this.root.addChild(node);
        this.plants[row][col] = new Plant(kind, row, col, x, z, node);

        // 关键修复：种植成功后复位选中。
        // 若保留 selected，玩家"再点一次卡片确认"会被 toggle 成取消选中，
        // 导致第二次种植时点草地毫无反应（原生 PvZ 也是种完即复位）。
        this.selected = null;
        if (this.highlight) this.highlight.active = false;
    }

    // ---------- GameContext 实现 ----------

    spawnPea(row: number, x: number, z: number): void {
        const node = ModelFactory.createPea();
        node.setPosition(x, 0.75, z);
        this.root.addChild(node);
        this.peas.push(new Projectile(row, x, z, node));
    }

    spawnSun(x: number, z: number, fromY: number): void {
        const node = ModelFactory.createSun();
        this.root.addChild(node);
        this.suns.push(new Sun(node, x, z, fromY, 1.1));
    }

    spawnSunAtPlant(plant: Plant): void {
        this.spawnSun(plant.x, plant.z + 0.2, 2.4);
    }

    findZombieAhead(row: number, x: number): Zombie | null {
        let best: Zombie | null = null;
        for (const z of this.zombies) {
            if (z.dead || z.row !== row || z.x < x) continue;
            if (!best || z.x < best.x) best = z;
        }
        return best;
    }

    findZombieAt(row: number, x: number): Zombie | null {
        let best: Zombie | null = null;
        let bestD = 0.4;
        for (const z of this.zombies) {
            if (z.dead || z.row !== row) continue;
            const d = Math.abs(z.x - x);
            if (d < bestD) { bestD = d; best = z; }
        }
        return best;
    }

    findPlantAhead(row: number, x: number): Plant | null {
        let best: Plant | null = null;
        for (const p of this.plants[row]) {
            if (!p || p.dead || p.x >= x) continue;
            if (!best || p.x > best.x) best = p;
        }
        return best;
    }

    isPlantAlive(plant: Plant): boolean {
        return this.plants[plant.row][plant.col] === plant && !plant.dead;
    }

    damageZombie(z: Zombie, dmg: number): void {
        z.takeDamage(dmg);
    }

    explodeAt(x: number, z: number, radius: number, damage: number): void {
        // 范围伤害：跨行按世界坐标距离判定，中心满伤害、边缘线性衰减到 35%
        let hit = 0;
        for (const zombie of this.zombies) {
            if (zombie.dead) continue;
            const dist = Math.hypot(zombie.x - x, zombie.z - z);
            if (dist > radius) continue;
            const factor = 1 - 0.65 * (dist / radius);
            zombie.takeDamage(damage * factor);
            hit++;
        }
        // 爆炸特效
        const node = ModelFactory.createBlast();
        node.setPosition(x, 0, z);
        this.root.addChild(node);
        this.blasts.push({ node, life: 0.45 });
        this.ui.flashHint(hit > 0 ? `💥 炸到 ${hit} 只僵尸！` : '💥 爆炸了');
    }

    onZombieReachedHouse(_z: Zombie): void {
        this.endGame(false);
    }

    // ---------- 波次 ----------

    private startWave(index: number): void {
        const wave = WAVES[index];
        let offset = 0;
        for (const entry of wave.entries) {
            for (let i = 0; i < entry.count; i++) {
                const row = entry.row >= 0 ? entry.row : Math.floor(Math.random() * ROWS);
                this.pending.push({ kind: entry.kind, row, at: this.elapsed + offset });
                offset += entry.gap;
            }
        }
    }

    private spawnZombie(kind: ZombieKind, row: number): void {
        const z = rowToZ(row);
        const node = ModelFactory.createZombie(kind);
        node.setPosition(SPAWN_X, 0, z);
        this.root.addChild(node);
        this.zombies.push(new Zombie(kind, row, SPAWN_X, z, node));
    }

    // ---------- 主循环 ----------

    update(dt: number): void {
        if (this.over) return;
        this.elapsed += dt;

        // 冷却
        for (let i = 0; i < this.cooldowns.length; i++) {
            if (this.cooldowns[i] > 0) this.cooldowns[i] = Math.max(0, this.cooldowns[i] - dt);
        }

        // 天空阳光
        this.skySunTimer += dt;
        if (this.skySunTimer >= SKY_SUN_INTERVAL) {
            this.skySunTimer = 0;
            this.spawnSun((Math.random() - 0.5) * (COLS * 1.1), (Math.random() - 0.5) * (ROWS * 1.05), 6);
        }

        // 波次触发
        while (this.waveIndex < WAVES.length && this.elapsed >= WAVES[this.waveIndex].time) {
            this.startWave(this.waveIndex);
            this.waveIndex++;
        }
        for (let i = this.pending.length - 1; i >= 0; i--) {
            if (this.elapsed >= this.pending[i].at) {
                const p = this.pending[i];
                this.spawnZombie(p.kind, p.row);
                this.pending.splice(i, 1);
            }
        }

        // 实体更新
        for (const row of this.plants) {
            for (const p of row) if (p) p.update(dt, this);
        }
        for (const z of this.zombies) z.update(dt, this);
        for (const p of this.peas) p.update(dt, this);
        for (const s of this.suns) s.update(dt);

        // 爆炸特效：快速放大、到期销毁
        for (let i = this.blasts.length - 1; i >= 0; i--) {
            const b = this.blasts[i];
            b.life -= dt;
            const scale = 0.5 + (0.45 - b.life) * 5;
            b.node.setScale(scale, scale, scale);
            if (b.life <= 0) {
                b.node.destroy();
                this.blasts.splice(i, 1);
            }
        }

        // 清理死亡植物
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const p = this.plants[r][c];
                if (p && p.dead) {
                    p.node.destroy();
                    this.plants[r][c] = null;
                }
            }
        }
        // 清理其他实体
        this.cleanup(this.zombies);
        this.cleanup(this.peas);
        this.cleanup(this.suns);

        const currentWave = Math.min(this.waveIndex, WAVES.length);
        this.ui.updateState(this.sun, currentWave, this.cooldowns, this.selected, dt);

        // 胜利：所有波次已生成且场上无僵尸、无待生成
        if (!this.over && this.waveIndex >= WAVES.length && this.pending.length === 0 && this.zombies.length === 0) {
            this.endGame(true);
        }
    }

    private cleanup<T extends { dead: boolean; node: Node }>(list: T[]): void {
        for (let i = list.length - 1; i >= 0; i--) {
            if (list[i].dead) {
                list[i].node.destroy();
                list.splice(i, 1);
            }
        }
    }

    private endGame(win: boolean): void {
        if (this.over) return;
        this.over = true;
        this.ui.updateState(this.sun, this.waveIndex, this.cooldowns, null);
        this.ui.showResult(win);
    }
}
