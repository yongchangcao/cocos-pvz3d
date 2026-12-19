import { Node } from 'cc';
import { PEA_DAMAGE, PEA_SPEED, SPAWN_X } from '../GameConfig';
import type { GameContext } from '../GameContext';

/** 豌豆子弹：沿本行向右飞，命中僵尸后消失。 */
export class Projectile {
    readonly row: number;
    readonly z: number;
    readonly node: Node;
    x: number;
    dead = false;

    constructor(row: number, x: number, z: number, node: Node) {
        this.row = row;
        this.x = x;
        this.z = z;
        this.node = node;
    }

    update(dt: number, ctx: GameContext): void {
        if (this.dead) return;
        this.x += PEA_SPEED * dt;
        this.node.setPosition(this.x, 0.75, this.z);

        const hit = ctx.findZombieAt(this.row, this.x);
        if (hit) {
            ctx.damageZombie(hit, PEA_DAMAGE);
            this.dead = true;
            return;
        }
        if (this.x > SPAWN_X + 1) {
            this.dead = true;
        }
    }
}
