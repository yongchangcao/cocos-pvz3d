import { Node } from 'cc';
import { PLANT_DEFS, PlantKind } from '../GameConfig';
import type { GameContext } from '../GameContext';

/** 植物实体。行为用简单的状态累积实现，不依赖 Cocos 组件生命周期。 */
export class Plant {
    readonly kind: PlantKind;
    readonly row: number;
    readonly col: number;
    readonly x: number;
    readonly z: number;
    readonly node: Node;

    hp: number;
    readonly maxHp: number;
    dead = false;

    private timer = 0;

    constructor(kind: PlantKind, row: number, col: number, x: number, z: number, node: Node) {
        this.kind = kind;
        this.row = row;
        this.col = col;
        this.x = x;
        this.z = z;
        this.node = node;
        this.hp = PLANT_DEFS[kind].hp;
        this.maxHp = this.hp;
    }

    update(dt: number, ctx: GameContext): void {
        if (this.dead) return;
        const def = PLANT_DEFS[this.kind];

        if (this.kind === PlantKind.Bomb) {
            // 炸弹：引信倒计时，到点爆炸并消亡（爆炸本身由 GameManager 处理）
            this.timer += dt;
            const fuse = def.fuse ?? 0.9;
            // 越接近爆炸闪得越快、涨得越大，给玩家明确预警
            const phase = Math.min(1, this.timer / fuse);
            const pulse = 1 + 0.12 * phase + 0.12 * phase * Math.sin(this.timer * (18 + 40 * phase));
            this.node.setScale(pulse, pulse, pulse);
            if (this.timer >= fuse) {
                ctx.explodeAt(this.x, this.z, def.blastRadius ?? 2.6, def.blastDamage ?? 450);
                this.dead = true;
            }
        } else if (this.kind === PlantKind.Sunflower) {
            this.timer += dt;
            if (this.timer >= def.interval) {
                this.timer -= def.interval;
                ctx.spawnSunAtPlant(this);
            }
            // 产阳光时轻微缩放，给点反馈
            const s = 1 + Math.sin(this.timer * 3) * 0.04;
            this.node.setScale(s, s, s);
        } else if (this.kind === PlantKind.Peashooter) {
            const target = ctx.findZombieAhead(this.row, this.x);
            if (target) {
                this.timer += dt;
                if (this.timer >= def.interval) {
                    this.timer = 0;
                    ctx.spawnPea(this.row, this.x + 0.55, this.z + 0.05);
                }
            } else {
                // 没有目标时保留少量蓄力，但不无限累积
                this.timer = Math.min(this.timer, def.interval * 0.5);
            }
        }
    }

    takeDamage(dmg: number): void {
        if (this.dead) return;
        this.hp -= dmg;
        if (this.hp <= 0) {
            this.hp = 0;
            this.dead = true;
        }
        // 受伤下沉一点，血量越低越扁
        const ratio = this.hp / this.maxHp;
        this.node.setScale(1, 0.6 + 0.4 * ratio, 1);
    }
}
