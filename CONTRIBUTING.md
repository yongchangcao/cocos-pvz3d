# Cocos Creator 项目 Git 提交规范

> 适用项目：NewProject（Cocos Creator 3.8.x）
> 工具链：Git + Git LFS + GitHub Desktop（配合 AI / MCP 辅助开发）
> 最后更新：2026-12-05

---

## 一、为什么要有这份规范

Cocos 工程有三点和普通代码仓库不同，直接套用通用 Git 习惯容易出事：

1. **场景 / Prefab 是文本 JSON**，可以 diff，但强依赖 `.meta` 里的 UUID；UUID 一丢，引用全断。
2. **贴图 / 音频 / 模型是二进制大文件**，必须走 Git LFS，否则仓库会迅速膨胀到无法推送。
3. **AI 通过 MCP 在编辑器内存里改场景**，未保存的改动在刷新资源库或重载场景时会消失。

所以下面的规则不是形式主义，每一条都对应一个真实会踩的坑。

---

## 二、文件分类与提交策略

| 类别 | 路径 | 提交？ | 说明 |
| --- | --- | --- | --- |
| 场景 | `assets/scenes/*.scene` | ✅ | 文本 JSON，可 diff、可合并 |
| Prefab | `assets/prefabs/*.prefab` | ✅ | 同上 |
| 脚本 | `assets/scripts/**/*.ts` | ✅ | 源码 |
| 资源元数据 | `assets/**/*.meta` | ✅ **必须** | 含 UUID，见第三节 |
| 图片 / 音频 / 模型 / 字体 | `assets/**/*.png .mp3 .fbx .ttf …` | ✅ | 走 Git LFS（`.gitattributes` 已配置） |
| 项目设置 | `settings/**` | ✅ | 引擎、构建、项目配置 |
| 扩展 | `extensions/**` | ✅ | 项目级插件（含 funplay-cocos-mcp） |
| 工程配置 | `package.json` / `tsconfig.json` | ✅ | |
| 缓存 | `library/` `temp/` `local/` `build/` | ❌ | 可重建，`.gitignore` 已排除 |
| 本地配置 | `profiles/` | ❌ | 含个人窗口布局、最近文件 |
| 依赖 | `node_modules/` | ❌ | 可重新安装 |
| 日志 / 密钥 | `*.log` `*.key` `secrets.json` | ❌ | 敏感信息禁止入库 |

---

## 三、`.meta` 文件——Cocos 最重要的规则

每个 `assets/` 下的资源都有一个同名 `.meta` 文件，里面记录该资源的 **UUID**。场景和 Prefab 里通过 UUID 引用资源，而不是文件名。

**三条铁律：**

1. **永远不要删除 `.meta`**。删了它，编辑器会重新生成一个新 UUID，所有引用它的地方全部变成"资源丢失"。
2. **不要手动修改 `.meta` 里的 `uuid` 字段**。
3. **移动 / 重命名资源要在 Cocos 编辑器里做**（资源管理器里拖拽或 F2），让编辑器同步更新 `.meta` 和所有引用。不要在 Windows 资源管理器里直接剪切文件。

> 提交前用 `git status` 看一眼：如果某个资源出现了"删除旧 .meta + 新增新 .meta"，多半是你在编辑器外动了文件，先撤销再回编辑器重做。

---

## 四、提交时机

**该提交：**

- 完成一个可运行的功能点（小步、频繁提交，别攒一大堆）
- 在编辑器里保存了场景 / Prefab 之后（`Ctrl+S`，标题栏的 `*` 消失）
- 新建或导入资源之后
- 修改脚本并确认编译无误之后
- AI 通过 MCP 改完场景、截图验证、保存之后

**不该提交：**

- 改到一半的功能、跑不通的代码
- 编辑器还开着未保存改动（`*` 还在）就提交
- 编译报错、控制台有红色异常时提交
- 纯缓存 / 临时文件（`.gitignore` 已挡住，但提交前仍看一下 status）

---

## 五、提交信息规范

采用 Conventional Commits 格式：

```
<type>(<scope>): <subject>

<body>   （可选，说明"为什么"而不是"做了什么"）
```

**type：**

| type | 用途 |
| --- | --- |
| `feat` | 新功能 |
| `fix` | 修复 bug |
| `scene` | 场景结构变更 |
| `asset` | 资源增删改（贴图 / 音频 / 模型 / Prefab） |
| `docs` | 文档 |
| `refactor` | 重构，不改变行为 |
| `perf` | 性能优化 |
| `chore` | 构建 / 配置 / 依赖 / LFS |

**scope**（按实际模块写，可省略）：`player`、`ui`、`scene`、`prefabs`、`build`、`deps`、`lfs`

**示例：**

```
feat(player): 添加角色移动跳跃控制器与可复用 Prefab
scene: 保存主场景，加入 Player 节点与相机配置
asset(ui): 导入开始按钮贴图（走 Git LFS）
fix(player): 修正跳跃时的地面检测阈值
chore(lfs): 配置二进制资产走 Git LFS
docs: 添加 Cocos 项目提交规范
```

**subject 要求：** 祈使句、不超过 50 字、结尾不加句号。

---

## 六、提交前检查清单

- [ ] 场景已在编辑器保存（标题栏无 `*`）
- [ ] `git status` 看过，没有意外文件
- [ ] 所有 `.meta` 文件都在，没有"删旧增新"
- [ ] 脚本编译无错误（Cocos 控制台无红色报错）
- [ ] 新加入的二进制文件确认走 LFS：`git lfs ls-files`
- [ ] 没有把 `library/`、`temp/`、`profiles/` 加进去

---

## 七、AI / MCP 辅助开发特别注意

这套工具链里 AI 是直接操作编辑器内存的，务必遵守：

1. **让 AI 改工程前先 `git commit` 一次**。改坏了用 `git diff` 定位，用 `git checkout -- <file>` 或 `git reset --hard HEAD` 回退。
2. **AI 创建的内容在未保存场景里，刷新资源库会丢失**。执行过 `asset-db:refresh` 或重新编译脚本后，场景会回到上次保存的状态——操作完立刻 `Ctrl+S`。
3. **先保存场景，再创建 Prefab**。节点必须先固化到场景数据模型，`scene:create-prefab` 才能找到它。
4. **每轮改动都让 AI 截图验证**（层级树 + 属性面板），确认节点和组件真的存在，再保存提交。
5. **提交信息里注明是 AI 辅助的大改动**，方便日后 review 时重点检查。

---

## 八、常用操作

**命令行：**

```bash
# 查看改动（一定养成习惯）
git status
git diff

# 提交
git add -A
git commit -m "feat(player): 添加角色控制器"

# 确认 LFS 接管
git lfs ls-files

# 回退单个文件到上次提交
git checkout -- path/to/file

# 查看历史
git log --oneline --graph -10
```

**GitHub Desktop：**

1. 打开项目（`File → Add Local Repository`，选 `I:\...\mcpTest\NewProject`）
2. 左侧 **Changes** 勾选要提交的文件，填 Summary，点 **Commit to main**
3. 顶部 **Fetch origin** 拉远端更新，**Push origin** 推送
4. 推送前确认已登录 GitHub 且配置了 remote（当前项目还没配，见第九节）

---

## 九、常见问题

**Q：提交了才发现漏了 `.meta`，资源引用断了怎么办？**
A：用 `git show HEAD~1:<资源路径>.meta` 找回旧 UUID，恢复文件后重新提交；或让 Cocos 重新导入资源，再手动修场景引用（较麻烦，优先找回旧文件）。

**Q：`.scene` 文件合并冲突了怎么办？**
A：它是 JSON，能在文本编辑器里看。冲突通常来自两个人同时改同一节点。优先在 Cocos 里重做改动；不要手改 JSON 里的 UUID。多人协作建议给场景分工，避免同时编辑同一场景。

**Q：Push 时提示 LFS 文件没上传？**
A：执行 `git lfs push --all origin main`。如果 LFS 对象太大超限，考虑压缩贴图或改存 CDN。

**Q：提交时一堆 CRLF / LF 警告？**
A：正常换行符提示，不影响功能。想消除可在仓库根加 `.gitattributes` 规则 `* text=auto`（注意别覆盖 LFS 规则）。

**Q：误删了场景 / 资源，怎么恢复？**
A：`git status` 看到删除后，`git checkout -- <文件路径>` 即可还原到上次提交的状态。

**Q：还没有远程仓库？**
A：在 GitHub 网页建一个空仓库，然后：
```bash
git remote add origin <仓库地址>
git push -u origin main
```
或在 GitHub Desktop 里登录账号后点 **Publish repository**。这步需要你的 GitHub 账号，无法代做。
