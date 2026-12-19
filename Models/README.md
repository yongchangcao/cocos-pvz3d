# 可编辑 3D 模型文件（OBJ）

这个目录包含 9 个**真正的模型文件**，可被 Blender / 3ds Max / Maya / Cinema4D 等任意 3D 软件直接打开编辑。

## 为什么之前没有模型文件？

游戏采用**程序化建模**：`../assets/scripts/ModelFactory.ts` 在运行时用引擎内置几何体（立方体/球/圆柱/圆锥）现场拼出所有模型。所以工程本身不依赖任何外部模型文件——零素材、开箱即用，但你在资源管理器里找不到 `.obj/.fbx` 文件。

这些 OBJ 文件是把 `ModelFactory.ts` 的几何体组合**导出成标准格式**，方便你查看、修改、替换或用于其他引擎。

## 模型清单

| 文件 | 说明 | 对应脚本 |
|---|---|---|
| `sunflower.obj` | 向日葵（茎+8花瓣+花心+眼睛） | ModelFactory.createPlant(Sunflower) |
| `peashooter.obj` | 豌豆射手（茎+叶+头+炮管+眼睛） | ModelFactory.createPlant(Peachooter) |
| `wallnut.obj` | 坚果墙（扁球+眼睛+嘴） | ModelFactory.createPlant(Wallnut) |
| `zombie_basic.obj` | 普通僵尸 | ModelFactory.createZombie(Basic) |
| `zombie_cone.obj` | 路障僵尸（+橙色路障锥） | ModelFactory.createZombie(Conehead) |
| `zombie_bucket.obj` | 铁桶僵尸（+铁桶） | ModelFactory.createZombie(Buckethead) |
| `pea.obj` | 豌豆子弹 | ModelFactory.createPea() |
| `sun.obj` | 阳光（金球+6道光芒） | ModelFactory.createSun() |
| `lawn.obj` | 整块草坪（45格+土壤+房子） | ModelFactory.createLawn() |

每个 `.obj` 都配一个同名 `.mtl` 材质文件，颜色与游戏内 `builtin-unlit.mainColor` 一致。坐标系为 **Y-up**，与 Cocos Creator 和 Blender 一致。

## 在 Blender 中打开

Blender → 文件 → 导入 → Wavefront (.obj) → 选择某个 `.obj`。材质颜色会自动加载。可以直接改模型、加动画、重新导出。

## 在 Cocos Creator 3.x 中使用（可选）

如果想用外部模型替换程序化模型：

1. 把 `.obj` + `.mtl` 拖进 Cocos 资源管理器的 `assets/` 下（3.x 支持 OBJ 导入为 Mesh）
2. 更推荐先在 Blender 里转成 `.glb`/`.fbx` 再导入，材质与动画支持更好
3. 导入后把资源挂到 `MeshRenderer.mesh` 上，替换 `ModelFactory` 里对应的 `createMesh(...)` 调用

## 重新生成

如果改了 `ModelFactory.ts` 的几何体参数，可运行本目录的导出脚本重新生成 OBJ：

```bash
python3 generate_models.py
```

脚本只依赖 Python 标准库，无需安装任何包。

## 验证状态

9 个 OBJ 均通过以下校验：
- 顶点索引合法（从 1 开始，无越界）
- MTL 引用文件存在
- 第三方 3D 库 trimesh 成功解析，包围盒有限、尺寸合理
