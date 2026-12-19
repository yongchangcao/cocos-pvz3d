import { Node } from 'cc';
import { SUN_VALUE } from '../GameConfig';

/** 阳光：从空中落到目标高度后停留，可被点击收集，超时消失。 */
export class Sun {
    readonly node: Node;
    readonly x: number;
    readonly z: number;
    readonly value = SUN_VALUE;
    collected = false;
    dead = false;

    private y: number;
    private readonly targetY: number;
    private life = 0;

    constructor(node: Node, x: number, z: number, fromY: number, targetY: number) {
        this.node = node;
        this.x = x;
        this.z = z;
        this.y = fromY;
        this.targetY = targetY;
        this.node.setPosition(x, fromY, z);
    }

    update(dt: number): void {
        if (this.dead) return;
        this.life += dt;

        if (this.y > this.targetY) {
            this.y = Math.max(this.targetY, this.y - 3.6 * dt);
            this.node.setPosition(this.x, this.y, this.z);
        }
        // 缓慢自转
        this.node.setRotationFromEuler(0, this.life * 45, 0);

        if (this.life > 13) this.dead = true;
    }
}
