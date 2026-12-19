/**
 * 全部 UI 由代码动态创建，挂到场景里的 Canvas 节点下。
 * 用 Graphics 画纯色背景，用系统字体 Label 显示文字，因此不依赖任何图片/字体资源。
 */

import {
    Color, director, EventTouch, Graphics, HorizontalTextAlignment, Label, Node,
    Overflow, UITransform, VerticalTextAlignment,
} from 'cc';
import { PLANT_DEFS, PlantKind, WAVES } from '../GameConfig';

const UI_LAYER = 1 << 25; // Layers.Enum.UI_2D

interface CardView {
    node: Node;
    bg: Graphics;
    cooldown: Graphics;
    labelCost: Label;
    selected: boolean;
}

export class GameUI {
    private readonly canvas: Node;
    private readonly onSelect: (kind: PlantKind) => void;
    private readonly onRestart: () => void;

    private labelSun!: Label;
    private labelWave!: Label;
    private labelHint!: Label;
    private cards: CardView[] = [];
    private resultNode: Node | null = null;
    private labelResult: Label | null = null;

    private width = 1280;
    private height = 720;

    /** 临时提示文字与剩余显示时间（秒），用于种植失败反馈 */
    private hintOverride = '';
    private hintTimer = 0;

    constructor(canvas: Node, onSelect: (kind: PlantKind) => void, onRestart: () => void) {
        this.canvas = canvas;
        this.onSelect = onSelect;
        this.onRestart = onRestart;

        const uiTransform = canvas.getComponent(UITransform);
        if (uiTransform) {
            this.width = uiTransform.contentSize.width;
            this.height = uiTransform.contentSize.height;
        }
        this.build();
    }

    private makeNode(name: string, x: number, y: number, w: number, h: number): Node {
        const n = new Node(name);
        n.layer = UI_LAYER;
        const t = n.addComponent(UITransform);
        t.setContentSize(w, h);
        n.setPosition(x, y, 0);
        this.canvas.addChild(n);
        return n;
    }

    private makeLabel(
        name: string, text: string, x: number, y: number, w: number, h: number,
        size: number, color: Color,
    ): Label {
        const n = this.makeNode(name, x, y, w, h);
        const l = n.addComponent(Label);
        l.string = text;
        l.fontSize = size;
        l.lineHeight = size + 6;
        l.color = color;
        l.horizontalAlign = HorizontalTextAlignment.CENTER;
        l.verticalAlign = VerticalTextAlignment.CENTER;
        l.overflow = Overflow.SHRINK;
        l.enableWrapText = false;
        return l;
    }

    private build(): void {
        const w = this.width;
        const h = this.height;

        // 顶部半透明信息条
        const bar = this.makeNode('TopBar', 0, h / 2 - 36, w, 72);
        const barG = bar.addComponent(Graphics);
        barG.fillColor = new Color(28, 34, 30, 190);
        barG.rect(-w / 2, -36, w, 72);
        barG.fill();

        this.labelSun = this.makeLabel('SunCount', '☀ 175', -w / 2 + 100, h / 2 - 36, 190, 52,
            28, new Color(255, 226, 90));
        this.labelWave = this.makeLabel('WaveCount', '波次 0 / 8', 0, h / 2 - 36, 220, 52,
            24, new Color(235, 240, 235));
        this.labelHint = this.makeLabel('Hint', '选卡片 → 点草地种植 · 点阳光收集', w / 2 - 220, h / 2 - 36,
            420, 52, 18, new Color(200, 214, 200));

        // 底部卡片栏
        const barBottom = this.makeNode('CardBar', 0, -h / 2 + 66, w, 132);
        const bgG = barBottom.addComponent(Graphics);
        bgG.fillColor = new Color(28, 34, 30, 190);
        bgG.rect(-w / 2, -66, w, 132);
        bgG.fill();

        // 按卡片数量动态居中排布（新增炸弹后共 4 张）
        const n = PLANT_DEFS.length;
        for (let i = 0; i < n; i++) {
            this.cards.push(this.createCard(i, (i - (n - 1) / 2) * 150, -h / 2 + 70));
        }
    }

    private createCard(index: number, x: number, y: number): CardView {
        const def = PLANT_DEFS[index];
        const cw = 132, ch = 112;
        const node = this.makeNode(`Card_${def.key}`, x, y, cw, ch);

        const bg = node.addComponent(Graphics);
        const drawBg = (selected: boolean) => {
            bg.clear();
            bg.fillColor = selected ? new Color(255, 236, 150, 235) : new Color(72, 92, 74, 235);
            bg.rect(-cw / 2, -ch / 2, cw, ch);
            bg.fill();
            bg.fillColor = new Color(30, 38, 32, 255);
            bg.rect(-cw / 2, ch / 2 - 4, cw, 4);
            bg.fill();
        };
        drawBg(false);

        // 卡片颜色标识
        const swatch = this.makeNode(`Swatch_${def.key}`, 0, 12, 0, 0);
        swatch.setParent(node);
        swatch.setPosition(0, 20, 0);
        const sg = swatch.addComponent(Graphics);
        sg.fillColor = new Color(def.color[0], def.color[1], def.color[2], 255);
        sg.rect(-22, -12, 44, 24);
        sg.fill();
        const swatchT = swatch.getComponent(UITransform)!;
        swatchT.setContentSize(44, 24);

        const labelName = this.makeLabel(`Name_${def.key}`, def.name, 0, -8, cw, 30, 20,
            new Color(255, 255, 255));
        labelName.node.setParent(node);
        labelName.node.setPosition(0, -10, 0);

        const labelCost = this.makeLabel(`Cost_${def.key}`, `☀ ${def.cost}`, 0, -34, cw, 26, 18,
            new Color(255, 224, 90));
        labelCost.node.setParent(node);
        labelCost.node.setPosition(0, -38, 0);

        // 冷却遮罩：从底部向上覆盖
        const cdNode = new Node(`Cooldown_${def.key}`);
        cdNode.layer = UI_LAYER;
        cdNode.addComponent(UITransform).setContentSize(cw, ch);
        cdNode.setPosition(0, 0, 0);
        node.addChild(cdNode);
        const cooldown = cdNode.addComponent(Graphics);

        node.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            // 阻止冒泡到 Canvas，否则点卡片会同时触发种植
            e.propagationStopped = true;
            this.onSelect(index as PlantKind);
        }, this);

        return { node, bg, cooldown, labelCost, selected: false };
    }

    /** 显示一条临时提示（覆盖默认提示若干秒） */
    flashHint(text: string, seconds = 2): void {
        this.hintOverride = text;
        this.hintTimer = seconds;
    }

    /** 更新阳光 / 波次 / 卡片状态 */
    updateState(sun: number, wave: number, cooldowns: number[], selected: PlantKind | null, dt = 0): void {
        this.labelSun.string = `☀ ${Math.floor(sun)}`;
        this.labelWave.string = `波次 ${wave} / ${WAVES.length}`;

        if (this.hintTimer > 0) {
            this.hintTimer = Math.max(0, this.hintTimer - dt);
            this.labelHint.string = this.hintOverride;
        } else {
            this.labelHint.string = '选卡片 → 点草地种植 · 点阳光收集';
        }

        for (let i = 0; i < this.cards.length; i++) {
            const card = this.cards[i];
            const isSel = selected === i;
            if (card.selected !== isSel) {
                card.selected = isSel;
                card.bg.clear();
                card.bg.fillColor = isSel ? new Color(255, 236, 150, 255) : new Color(72, 92, 74, 235);
                card.bg.rect(-66, -56, 132, 112);
                card.bg.fill();
            }
            const cd = cooldowns[i] ?? 0;
            card.cooldown.clear();
            if (cd > 0) {
                const total = PLANT_DEFS[i].cooldown;
                const ratio = Math.min(1, cd / total);
                card.cooldown.fillColor = new Color(10, 14, 12, 175);
                card.cooldown.rect(-66, -56, 132, 112 * ratio);
                card.cooldown.fill();
            }
        }
    }

    /** 显示胜负面板 */
    showResult(win: boolean): void {
        if (this.resultNode) return;
        const w = this.width, h = this.height;
        const node = this.makeNode('ResultPanel', 0, 0, w, h);
        const g = node.addComponent(Graphics);
        g.fillColor = new Color(0, 0, 0, 170);
        g.rect(-w / 2, -h / 2, w, h);
        g.fill();

        this.labelResult = this.makeLabel('ResultText', win ? '通关成功！' : '僵尸进屋了…', 0, 60, w, 90,
            52, new Color(255, 240, 180));
        this.labelResult.node.setParent(node);
        this.labelResult.node.setPosition(0, 60, 0);

        const btn = new Node('RestartBtn');
        btn.layer = UI_LAYER;
        btn.addComponent(UITransform).setContentSize(220, 64);
        btn.setPosition(0, -40, 0);
        node.addChild(btn);
        const bkg = btn.addComponent(Graphics);
        bkg.fillColor = new Color(86, 156, 92, 255);
        bkg.rect(-110, -32, 220, 64);
        bkg.fill();
        const lbl = this.makeLabel('RestartLabel', '重新开始', 0, 0, 220, 60, 26, new Color(255, 255, 255));
        lbl.node.setParent(btn);
        lbl.node.setPosition(0, 0, 0);
        btn.on(Node.EventType.TOUCH_END, () => {
            this.onRestart();
            director.loadScene(director.getScene()!.name);
        }, this);

        this.resultNode = node;
    }
}
