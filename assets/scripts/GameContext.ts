/**
 * 实体与主控之间的解耦接口。
 * 实体只依赖这个接口，不直接依赖 GameManager，避免循环引用。
 */

import type { Plant } from './entities/Plant';
import type { Zombie } from './entities/Zombie';

export interface GameContext {
    /** 发射一颗豌豆 */
    spawnPea(row: number, x: number, z: number): void;
    /** 在指定世界坐标生成阳光（fromY 为掉落起始高度） */
    spawnSun(x: number, z: number, fromY: number): void;
    /** 向日葵产阳光 */
    spawnSunAtPlant(plant: Plant): void;
    /** 找本行中位于 x 右侧最近的僵尸 */
    findZombieAhead(row: number, x: number): Zombie | null;
    /** 找本行中靠近 x 的僵尸（子弹命中判定） */
    findZombieAt(row: number, x: number): Zombie | null;
    /** 找本行中位于 x 左侧最近的存活植物 */
    findPlantAhead(row: number, x: number): Plant | null;
    /** 植物是否已死亡/被移除 */
    isPlantAlive(plant: Plant): boolean;
    /** 僵尸受击 */
    damageZombie(z: Zombie, dmg: number): void;
    /** 炸弹爆炸：对 (x,z) 半径 radius 内所有僵尸造成 damage 伤害（距离衰减） */
    explodeAt(x: number, z: number, radius: number, damage: number): void;
    /** 僵尸进屋 */
    onZombieReachedHouse(z: Zombie): void;
}
