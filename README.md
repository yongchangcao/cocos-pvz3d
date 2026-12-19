# 3D 植物大战僵尸（Cocos Creator 3.x）

一个自包含的 3D 塔防游戏工程，仿《植物大战僵尸》核心玩法。所有 3D 模型由引擎内置几何体（立方体/球/圆柱/圆锥）在运行时拼出，**不依赖任何外部模型、贴图、字体或音频资源**。

## 两种运行方式

| 方式 | 路径 | 适合场景 | 是否需要装软件 |
|---|---|---|---|
| **浏览器可玩版（推荐先看这个）** | `../PvZ3D-Web/index.html` | 立刻看到画面和手感，已实测跑通 | 否，双击 HTML 即可 |
| **Cocos Creator 工程** | `./`（本目录） | 导入编辑器继续开发、改代码 | 需 Cocos Creator 3.8.x |

浏览器版的数值、模型、波次、行为与 Cocos 工程完全一致，由 Three.js 驱动，引擎文件 `three.min.js` 已随附（离线可用）。直接双击 `PvZ3D-Web/index.html` 即可游玩。

### 关于模型文件

游戏采用**程序化建模**（`ModelFactory.ts` 用内置几何体运行时拼出模型），因此不依赖外部模型文件。为方便你在 Blender 等软件里查看/编辑/替换模型，`Models/` 目录额外提供了 **9 个标准 OBJ 模型 + MTL 材质**（向日葵、豌豆射手、坚果墙、3 种僵尸、豌豆、阳光、草坪），详情见 `Models/README.md`。

## 运行环境（Cocos 工程）

- **Cocos Creator 3.8.x**（用 3.6~3.8 打开也可以，代码基于 3.8 API）
- 不要用 2.x 打开，工程格式不兼容

## 如何打开运行

1. 打开 Cocos Creator → **项目 → 打开项目** → 选择本目录 `PvZ3D`
2. 首次打开会导入资源、生成 `temp/`、`library/` 目录，稍等片刻
3. 在资源管理器双击 `assets/scenes/Main.scene` 打开主场景
4. 点击编辑器上方的 **预览（▶）** 按钮，浏览器里即可游玩

### 打开场景就能看到模型（编辑器预览）

`GameBootstrap` 使用了 `@executeInEditMode`，因此**在编辑器里打开 `Main.scene` 时会自动显示一套静态示例模型**：整块草坪、向日葵/豌豆射手/坚果墙、3 种僵尸、豌豆与阳光。这解决了"打开场景却空空如也看不到模型"的问题。

- 这些预览节点挂在 `GameRoot` 下的 `__EditorPreview__` 节点里，**仅用于编辑器查看，不会写入 `.scene` 文件**，也不会影响游戏运行。
- 点 **预览（▶）** 运行游戏时，预览节点会被自动清理，游戏逻辑动态创建真正可交互的模型。
- 如果预览没出现：在资源管理器里**重新双击** `Main.scene`，或改动一下脚本触发编辑器重新编译即可。
- 若控制台报 `Missing class: ...` / `Script attached to 'GameRoot' is missing`：这是旧版本场景里脚本组件 `__type__` 用了错误的 22 字符 ID 导致，本版本已修正为正确的 23 字符 classId（`3f7a9HCbYROW5owfB2OL0tq`），重新导入工程即可。
- 场景文件里本身只有 3 个相机/Canvas 节点和 1 个 `GameRoot`，游戏内容由脚本动态创建，这是为了让工程零素材依赖、开箱即用。

## 玩法说明

- **选卡片 → 点草地**：底部有三张植物卡片，点选后再点草坪格子即可种下
  - 向日葵（☀50）：每 7 秒产出 25 阳光，点击掉落的阳光收集
  - 豌豆射手（☀100）：向本行最近的僵尸持续发射豌豆
  - 坚果墙（☀50）：高血量，用来拖延僵尸
- **卡片下方灰色遮罩**：种植冷却进度，冷却结束才能再次种植
- **点阳光收集**：天上会定期掉阳光，向日葵也会产出，都要点击收集
- **胜负**：撑过全部 8 波僵尸即通关；任意僵尸走到最左侧房子即失败
- **重新开始**：结算面板上有重开按钮

## 目录结构

```
assets/
  scenes/Main.scene            主场景（相机 + Canvas + GameRoot）
  scripts/
    GameBootstrap.ts           启动入口（挂在 GameRoot 上；@executeInEditMode 编辑器预览模型）
    GameManager.ts             主控：阳光/波次/点击/胜负
    GameConfig.ts              全部数值配置（行列为 5×9，可在此调平衡）
    GameContext.ts             实体与主控的解耦接口
    ModelFactory.ts            用内置几何体拼 3D 模型
    entities/                  Plant / Zombie / Projectile / Sun
    ui/GameUI.ts               代码动态创建的 HUD 与卡片
  Models/                      9 个可编辑 OBJ 模型 + MTL（见 Models/README.md）
    generate_models.py         从 ModelFactory 重新导出 OBJ 的脚本
```

## 常见调整

- **改平衡性**：编辑 `GameConfig.ts` 里的 `PLANT_DEFS`、`ZOMBIE_DEFS`、`WAVES`
- **改网格大小**：`ROWS` / `COLS` / `CELL`
- **改视角**：场景里 `Main Camera` 节点的位置与旋转（当前俯角约 -47°）
- **卡片选中高亮/UI 配色**：`ui/GameUI.ts`

## 已验证

- 全部 10 个 TypeScript 脚本通过 Cocos Creator 3.8.8 官方 `cc.d.ts` 类型检查（tsc --noEmit，0 错误）
- 场景与所有 meta 的 UUID 对应一致、JSON 结构合法、引用索引完整
- 浏览器版在真实浏览器中实测通过：3D 渲染、三种植物种植与冷却、阳光经济、8 波僵尸生成、豌豆攻击命中、胜负判定、重开按钮均正常
