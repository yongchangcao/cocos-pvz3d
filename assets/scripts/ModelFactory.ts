/**
 * 用 Cocos 内置几何体（box/sphere/cylinder/cone）拼出全部 3D 模型。
 * 优点：工程自包含，不依赖任何外部模型、贴图或材质资源。
 * 材质统一使用 builtin-unlit + mainColor，不依赖灯光，颜色稳定。
 */

import { Color, Material, Mesh, MeshRenderer, Node, primitives, utils, Vec3 } from 'cc';
import { CELL, COLS, PlantKind, PLANT_DEFS, ROWS, ZombieKind, ZOMBIE_DEFS, rowToZ, colToX } from './GameConfig';

const materialCache = new Map<string, Material>();
const meshCache = new Map<string, Mesh>();

function getMaterial(r: number, g: number, b: number): Material {
    const key = `${r}_${g}_${b}`;
    let mat = materialCache.get(key);
    if (!mat) {
        mat = new Material();
        mat.initialize({ effectName: 'builtin-unlit' });
        mat.setProperty('mainColor', new Color(r, g, b, 255));
        materialCache.set(key, mat);
    }
    return mat;
}

function getBox(w: number, h: number, l: number): Mesh {
    const key = `b_${w}_${h}_${l}`;
    let m = meshCache.get(key);
    if (!m) {
        m = utils.createMesh(primitives.box({ width: w, height: h, length: l }));
        meshCache.set(key, m);
    }
    return m;
}

function getSphere(r: number): Mesh {
    const key = `s_${r}`;
    let m = meshCache.get(key);
    if (!m) {
        m = utils.createMesh(primitives.sphere(r, { segments: 12 }));
        meshCache.set(key, m);
    }
    return m;
}

function getCylinder(r: number, h: number): Mesh {
    const key = `c_${r}_${h}`;
    let m = meshCache.get(key);
    if (!m) {
        m = utils.createMesh(primitives.cylinder(r, r, h, { radialSegments: 12 }));
        meshCache.set(key, m);
    }
    return m;
}

function getCone(r: number, h: number): Mesh {
    const key = `n_${r}_${h}`;
    let m = meshCache.get(key);
    if (!m) {
        m = utils.createMesh(primitives.cone(r, h, { radialSegments: 12 }));
        meshCache.set(key, m);
    }
    return m;
}

/** 创建一个带 MeshRenderer 的子节点 */
function part(
    parent: Node,
    mesh: Mesh,
    color: [number, number, number],
    x: number,
    y: number,
    z: number,
    name = 'part',
): Node {
    const n = new Node(name);
    const mr = n.addComponent(MeshRenderer);
    mr.mesh = mesh;
    mr.material = getMaterial(color[0], color[1], color[2]);
    n.setPosition(x, y, z);
    parent.addChild(n);
    return n;
}

export class ModelFactory {
    /** 创建整块草坪（深浅相间的格子 + 外围土框） */
    static createLawn(): Node {
        const root = new Node('Lawn');

        // 土壤底座
        part(root, getBox(COLS * CELL + 0.9, 0.5, ROWS * CELL + 0.9), [92, 66, 42], 0, -0.35, 0, 'Soil');

        const dark: [number, number, number] = [76, 150, 68];
        const light: [number, number, number] = [92, 170, 78];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const color = (r + c) % 2 === 0 ? dark : light;
                part(
                    root, getBox(CELL * 0.98, 0.12, CELL * 0.98), color,
                    colToX(c), -0.02, rowToZ(r), `Cell_${r}_${c}`,
                );
            }
        }

        // 左侧"房子"边界，提示失败线
        part(root, getBox(0.6, 1.8, ROWS * CELL + 1.2), [120, 86, 60], -COLS * CELL / 2 - 0.9, 0.7, 0, 'House');

        return root;
    }

    /** 创建植物模型 */
    static createPlant(kind: PlantKind): Node {
        const def = PLANT_DEFS[kind];
        const root = new Node(def.key);
        const stem: [number, number, number] = [54, 138, 62];

        if (kind === PlantKind.Sunflower) {
            part(root, getCylinder(0.07, 0.75), stem, 0, 0.38, 0, 'Stem');
            // 花瓣：一圈黄色小球
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                part(root, getSphere(0.2), [def.color[0], def.color[1], def.color[2]],
                    Math.cos(a) * 0.33, 0.88, Math.sin(a) * 0.33, 'Petal');
            }
            part(root, getSphere(0.26), [122, 78, 34], 0, 0.9, 0, 'Core');
            // 眼睛
            part(root, getSphere(0.055), [30, 30, 30], -0.11, 0.94, 0.22, 'Eye');
            part(root, getSphere(0.055), [30, 30, 30], 0.11, 0.94, 0.22, 'Eye');
        } else if (kind === PlantKind.Peashooter) {
            part(root, getCylinder(0.08, 0.6), stem, 0, 0.3, 0, 'Stem');
            // 叶片
            part(root, getBox(0.42, 0.06, 0.2), [64, 156, 70], -0.22, 0.28, 0, 'Leaf');
            part(root, getBox(0.42, 0.06, 0.2), [64, 156, 70], 0.22, 0.28, 0, 'Leaf');
            // 头部与炮管（朝 +x，即僵尸方向）
            part(root, getSphere(0.36), [def.color[0], def.color[1], def.color[2]], 0, 0.75, 0, 'Head');
            const barrel = part(root, getCylinder(0.13, 0.5), [58, 150, 66], 0.38, 0.75, 0, 'Barrel');
            barrel.setRotationFromEuler(0, 0, -90);
            part(root, getSphere(0.05), [25, 25, 25], 0.18, 0.83, 0.20, 'Eye');
            part(root, getSphere(0.05), [25, 25, 25], 0.18, 0.83, -0.20, 'Eye');
        } else if (kind === PlantKind.Wallnut) {
            // 坚果墙：扁球体 + 面部
            const nut = part(root, getSphere(0.46), [def.color[0], def.color[1], def.color[2]], 0, 0.45, 0, 'Nut');
            nut.setScale(0.85, 1.15, 0.8);
            part(root, getSphere(0.06), [35, 28, 22], -0.15, 0.55, 0.36, 'Eye');
            part(root, getSphere(0.06), [35, 28, 22], 0.15, 0.55, 0.36, 'Eye');
            part(root, getBox(0.28, 0.04, 0.04), [70, 45, 30], 0, 0.32, 0.38, 'Mouth');
        } else {
            // 樱桃炸弹：两颗红色球体 + 顶部绿色引信
            const cherryColor: [number, number, number] = [def.color[0], def.color[1], def.color[2]];
            part(root, getSphere(0.34), cherryColor, -0.24, 0.36, 0, 'CherryL');
            part(root, getSphere(0.34), cherryColor, 0.24, 0.40, 0.05, 'CherryR');
            const stem = part(root, getCylinder(0.035, 0.22), [60, 150, 66], 0, 0.78, 0, 'Fuse');
            stem.setRotationFromEuler(0, 0, 18);
            part(root, getSphere(0.06), [255, 220, 90], 0.06, 0.9, 0, 'Spark');
            part(root, getSphere(0.05), [30, 20, 20], -0.32, 0.42, 0.28, 'Eye');
            part(root, getSphere(0.05), [30, 20, 20], 0.16, 0.46, 0.32, 'Eye');
        }

        return root;
    }

    /** 爆炸特效：橙色火球 + 深色烟圈，由 GameManager 短时间放大后销毁 */
    static createBlast(): Node {
        const root = new Node('Blast');
        part(root, getSphere(0.6), [255, 150, 40], 0, 0.6, 0, 'Fire');
        part(root, getSphere(0.38), [255, 235, 130], 0, 0.6, 0, 'Core');
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            part(root, getSphere(0.18), [90, 90, 90], Math.cos(a) * 0.7, 0.5 + (i % 2) * 0.3, Math.sin(a) * 0.7, 'Smoke');
        }
        return root;
    }

    /** 创建僵尸模型，返回根节点；帽子作为子节点便于区分类型 */
    static createZombie(kind: ZombieKind): Node {
        const def = ZOMBIE_DEFS[kind];
        const root = new Node(def.key);
        root.setScale(def.scale, def.scale, def.scale);

        const shirt: [number, number, number] = [96, 104, 122];
        const skin: [number, number, number] = [176, 196, 158];

        // 腿与身体
        part(root, getBox(0.22, 0.6, 0.24), [70, 74, 92], -0.15, 0.3, 0, 'LegL');
        part(root, getBox(0.22, 0.6, 0.24), [70, 74, 92], 0.15, 0.3, 0, 'LegR');
        part(root, getBox(0.62, 0.72, 0.36), shirt, 0, 0.95, 0, 'Body');
        // 伸出的双臂（朝 -x，即前进方向）
        part(root, getBox(0.6, 0.16, 0.16), skin, -0.45, 1.05, 0.26, 'ArmL');
        part(root, getBox(0.6, 0.16, 0.16), skin, -0.45, 1.05, -0.26, 'ArmR');
        // 头
        part(root, getSphere(0.3), skin, 0, 1.6, 0, 'Head');
        part(root, getSphere(0.055), [25, 25, 30], -0.13, 1.64, 0.25, 'EyeL');
        part(root, getSphere(0.055), [25, 25, 30], 0.05, 1.64, 0.27, 'EyeR');

        if (kind === ZombieKind.Conehead) {
            part(root, getCone(0.3, 0.55), [230, 138, 52], 0, 2.05, 0, 'Cone');
        } else if (kind === ZombieKind.Buckethead) {
            part(root, getCylinder(0.31, 0.5), [162, 168, 176], 0, 2.0, 0, 'Bucket');
            part(root, getCylinder(0.33, 0.07), [126, 132, 140], 0, 2.26, 0, 'BucketRim');
        }

        return root;
    }

    /** 豌豆子弹 */
    static createPea(): Node {
        const root = new Node('Pea');
        part(root, getSphere(0.16), [92, 220, 88], 0, 0, 0, 'Bullet');
        return root;
    }

    /** 阳光：金色球 + 一圈短光芒 */
    static createSun(): Node {
        const root = new Node('Sun');
        part(root, getSphere(0.34), [255, 224, 78], 0, 0, 0, 'Core');
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const ray = part(root, getBox(0.12, 0.34, 0.12), [255, 196, 46],
                Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0, 'Ray');
            ray.setRotationFromEuler(0, 0, -(a * 180 / Math.PI));
        }
        return root;
    }

    /** 选中植物时显示的半透明感高亮框（用亮黄色细框表示） */
    static createCellHighlight(): Node {
        const root = new Node('CellHighlight');
        part(root, getBox(CELL * 0.96, 0.03, CELL * 0.96), [255, 246, 150], 0, 0.08, 0, 'Frame');
        return root;
    }

    /** 世界坐标工具：把节点放到某个格子上方 */
    static placeAtCell(node: Node, row: number, col: number, y = 0): void {
        const pos = new Vec3(colToX(col), y, rowToZ(row));
        node.setPosition(pos);
    }
}
