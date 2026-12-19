import { Node } from 'cc';
import { LOSE_X, ZOMBIE_DEFS, ZombieKind } from '../GameConfig';
import type { GameContext } from '../GameContext';
import type { Plant } from './Plant';

/** 僵尸实体：向左行进，遇到同行植物停下啃食。 */
export class Zombie {
    readonly kind: ZombieKind;
    readonly row: number;
    readonly z: number;
    readonly node: Node;

    x: number;
    hp: number;
    readonly maxHp: number;
    readonly speed: number;
    readonly dps: number;
    dead = false;

    private eating: Plant | null = null;
    private walkTime = 0;

    constructor(kind: ZombieKind, row: number, x: number, z: number, node: Node) {
        this.kind = kind;
        this.row = row;
        this.x = x;
        this.z = z;
        this.node = node;
        const def = ZOMBIE_DEFS[kind];
        this.hp = def.hp;
        this.maxHp = def.hp;
        this.speed = def.speed;
        this.dps = def.dps;
    }

    update(dt: number, ctx: GameContext): void {
        if (this.dead) return;

        // 正在啃食：目标死了就继续走
        if (this.eating) {
            if (this.eating.dead || !ctx.isPlantAlive(this.eating)) {
                this.eating = null;
            } else {
                this.eating.takeDamage(this.dps * dt);
                // 啃食时头部前后摆动
                this.walkTime += dt * 10;
                this.node.setRotationFromEuler(0, Math.sin(this.walkTime) * 7, 0);
                return;
            }
        }

        // 找前方最近的植物，进入攻击距离就开吃
        const plant = ctx.findPlantAhead(this.row, this.x);
        if (plant && this.x - plant.x < 0.95) {
            this.eating = plant;
            return;
        }

        // 向左推进
        this.x -= this.speed * dt;
        this.node.setPosition(this.x, 0, this.z);
        this.walkTime += dt * 7;
        this.node.setRotationFromEuler(0, Math.sin(this.walkTime) * 5, Math.sin(this.walkTime * 0.5) * 3);

        if (this.x <= LOSE_X) {
            ctx.onZombieReachedHouse(this);
        }
    }

    takeDamage(dmg: number): void {
        if (this.dead) return;
        this.hp -= dmg;
        if (this.hp <= 0) {
            this.hp = 0;
            this.dead = true;
        }
    }
}
