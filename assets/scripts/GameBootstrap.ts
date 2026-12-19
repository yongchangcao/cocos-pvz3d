/**
 * 启动组件：挂在场景的 GameRoot 节点上。
 *
 * 编辑模式（@executeInEditMode）：
 *   打开 Main.scene 时自动用 ModelFactory 搭建一套静态展示模型
 *   （草坪 / 3 种植物 / 3 种僵尸 / 豌豆 / 阳光），让编辑器里就能看到游戏内容，
 *   而不是一个空场景。这些预览节点只在编辑器里可见，不会写入 .scene 文件，
 *   进入运行时会被清理，不会与游戏逻辑生成的模型重复。
 *
 * 运行模式：
 *   由 GameManager 动态创建全部模型、UI 与游戏逻辑。
 */

import { _decorator, Camera, Component, find, Node } from 'cc';
import { EDITOR } from 'cc/env';
import { GameManager } from './GameManager';
import { ModelFactory } from './ModelFactory';
import { PlantKind, ZombieKind, colToX, rowToZ } from './GameConfig';

const { ccclass, executeInEditMode } = _decorator;

/** 编辑器预览根节点名称（运行时据此清理） */
const PREVIEW_NODE = '__EditorPreview__';

@ccclass('GameBootstrap')
@executeInEditMode
export class GameBootstrap extends Component {
    private manager: GameManager | null = null;

    onLoad(): void {
        if (EDITOR) {
            this.buildEditorPreview();
        } else {
            // 运行模式：清掉可能被保存进场景的预览节点，避免与动态模型重叠
            this.clearEditorPreview();
        }
    }

    start(): void {
        // 编辑模式只展示静态模型，不启动游戏逻辑
        if (EDITOR) return;

        const canvas: Node | null = find('Canvas');
        const cameraNode: Node | null = find('Main Camera');
        const camera: Camera | null = cameraNode ? cameraNode.getComponent(Camera) : null;

        if (!canvas) {
            console.error('[PvZ3D] 场景中找不到 Canvas 节点');
            return;
        }

        this.manager = new GameManager(this.node, canvas, camera);
        console.log('[PvZ3D] 游戏已启动');
    }

    update(dt: number): void {
        if (!EDITOR && this.manager) this.manager.update(dt);
    }

    /** 编辑模式：搭建一套静态展示模型，仅用于编辑器预览 */
    private buildEditorPreview(): void {
        this.clearEditorPreview();
        const root = new Node(PREVIEW_NODE);
        this.node.addChild(root);

        // 草坪（45 格 + 土壤底座 + 左侧房子）
        root.addChild(ModelFactory.createLawn());

        // 示例植物：向日葵 / 豌豆射手 / 坚果墙
        const plants: [PlantKind, number, number][] = [
            [PlantKind.Sunflower, 0, 0], [PlantKind.Sunflower, 3, 0],
            [PlantKind.Peashooter, 1, 1], [PlantKind.Peashooter, 2, 1],
            [PlantKind.Peashooter, 4, 1], [PlantKind.Wallnut, 3, 2],
        ];
        for (const [kind, row, col] of plants) {
            const p = ModelFactory.createPlant(kind);
            p.setPosition(colToX(col), 0, rowToZ(row));
            root.addChild(p);
        }

        // 示例僵尸：普通 / 路障 / 铁桶
        const zombies: [ZombieKind, number, number][] = [
            [ZombieKind.Basic, 1, 7],
            [ZombieKind.Conehead, 2, 8],
            [ZombieKind.Buckethead, 4, 6],
        ];
        for (const [kind, row, col] of zombies) {
            const z = ModelFactory.createZombie(kind);
            z.setPosition(colToX(col), 0, rowToZ(row));
            root.addChild(z);
        }

        // 一颗飞行中的豌豆 + 一枚阳光
        const pea = ModelFactory.createPea();
        pea.setPosition(colToX(3), 0.8, rowToZ(1));
        root.addChild(pea);
        const sun = ModelFactory.createSun();
        sun.setPosition(colToX(2), 1.5, rowToZ(4));
        root.addChild(sun);
    }

    /** 清除编辑器预览节点（防重复堆叠 / 运行时清理） */
    private clearEditorPreview(): void {
        const old = this.node.getChildByName(PREVIEW_NODE);
        if (old) old.destroy();
    }
}
