# Myriad Figure

[`@myriad/figure`](https://github.com/Myriad-You/myriad-figure) 是 Myriad 2.5D 形象的**表演机制层**：在浏览器中运行一套已经制作好的 rig 包，将行为排程、说话、唱歌、触摸与导演指令合成为每帧参数并驱动舞台。具体“做什么、何时做”由可替换的 `FigureDirection` 方向接口决定，包内附带一份简洁的默认方向 `DEFAULT_DIRECTION`；本仓库**不包含**从分层立绘生成 rig 包的工具。

> **预发布状态**：1.0 之前各入口导出的名字与数据形状随时可能调整。

## 分层定位

| 层级 | 所属包 / 仓库 | 许可 | 职责 |
| --- | --- | --- | --- |
| **渲染层** | [`@myriad-you/figure-player`](https://github.com/Myriad-You/myriad-figure-player) | MIT | WebGL2 舞台、网格变形、头壳转头、物理结算、命中检测与姿势快照 |
| **机制层（本仓库）** | `@myriad/figure` | Apache-2.0 | 表演驱动与行为协调（`anime25drig/`、`motion/`、`speech/`、`singing/`、`interaction/`、`events/`）、通道 `FigureChannel`、错误 `FigureError`、轨迹 `FigureTrace`、`FigureDirection` 接口与默认方向 `DEFAULT_DIRECTION` |

## 引入方式

本包目前未发布到 npm，外部项目通过 Git 依赖（`github:Myriad-You/myriad-figure#<提交>`）或工作区子模块直接引入 TypeScript 源码：

- **默认方向开箱即用**：直接使用 `./anime25drig`、`./motion`、`./speech` 等标准入口，内部会自动接好 `DEFAULT_DIRECTION`。
- **接入自定义方向**：通过 `./direction` 实现 `FigureDirection` 接口，并从 `./shared/*`（`./shared/anime25drig`、`./shared/motion`、`./shared/speech`、`./shared/testing`）取用未绑定默认方向的纯机制模块自行组装。

页面与形象实例之间的通信通过 `FigureChannel` 派发：表演指令、说话、状态变更与对方打字信号均走同一通道；运行报错使用带结构化错误码与参数的 `FigureError`（附英文兜底文案，页面可按码自行翻译）。

## 入口一览

消费方**只能**通过 `package.json` 的 `exports` 引入以下入口，其余内部路径不作外部承诺：

| 分类 | 入口 | 说明 |
| --- | --- | --- |
| **核心与通道** | `.` | `FigureChannel`、`FigureError`、`FIGURE_ERROR_TEXT`、`isFigureErrorCode`、`FigureTrace`、`NO_TRACE` |
| **标准机制（含默认方向）** | `./anime25drig` | `Anime25DPlayer`、`idleSpeechDriverPatch`、姿势读写与舞台调度封装 |
| | `./motion` | 运动协调器、运行时工厂（`createLiveMotionRuntime`、`createPreviewMotionRuntime`）、`MusicMotionSource`、`TouchMotionSource` |
| | `./speech` | 说话事件、文本/音频韵律对齐（`alignTextProsody`）与口型驱动 |
| | `./singing` | 音乐节拍信号、歌词处理 |
| | `./interaction` | 触摸区域与交互事件 |
| | `./events` | 表演与状态派发事件（`sanitizePerformanceDirective`、`meropePerformanceEventDetail`、`meropeStateEventDetail`） |
| | `./performance` | 表演活动与心情分档（`MeropeActivity`、`MoodBand`、`moodBand` 及来自渲染层 `./contract` 的相关类型） |
| **方向接口** | `./direction` | `FigureDirection` 完整接口定义、`DEFAULT_DIRECTION`、`OWNERSHIP_ONLY_POSE_ARBITER` |
| **共享纯机制（不含默认方向）** | `./shared/anime25drig` | 仅机制自身导出，不含绑定 `DEFAULT_DIRECTION` 的类与工厂 |
| | `./shared/motion` | 同上（供自定义方向组合协调器与运行时） |
| | `./shared/speech` | 同上 |
| | `./shared/testing` | 不含默认方向假设的测试辅助与黄金帧基础工具 |
| **工作台与 rig 占位** | `./workbench` | 工作台所需的表情预设、姿势修正定位、探针等导出 |
| | `./rig` | 仅保留调用形状、类型与校验器（如 `isRigManifest`、`isLiveMeropeManifest`）；实际制作工具已抽离（见下文） |
| | `./rig/node` | 同上（Node 入口占位与类型导出） |
| **内部与测试** | `./internals` | 机制内部零件，不作稳定承诺 |
| | `./testing` | 带默认方向的测试夹具 |
| | `./testing/node` | Node 环境下的测试夹具与默认方向黄金帧跑法 |

## 默认方向（`DEFAULT_DIRECTION`）

未向播放器、运行时、音乐源或说话源传入自定义 `FigureDirection` 时，均使用 `./direction` 导出的 `DEFAULT_DIRECTION`（源码在 `src/defaultDirection/`），按以下固定规则运行：

- **闲时与目光**：闲时动作按固定顺序每 4–7 秒轮转；目光定时向旁瞥视后收回，只动眼部与头部。
- **思考**：保持固定的思考姿势——视线向上并偏向一侧、头部保持不低垂。
- **倾听**：对方正在输入时持续维持一个 `listen` 提示，停止输入 2.5 秒后释放。
- **站姿与微笑**：站姿不随心情改变，采用单一中性姿态；不说话且心情值超过 60 时嘴角微微上扬。
- **唱歌与跟音乐**：唱歌采用单一固定动势并在每个锁定节拍点头一次；音乐来源停止时保持静止，检测到歌词句时进入唱歌，其余段落为倾听。
- **说话**：仅按页面音频对齐韵律中的重音（`alignTextProsody` 每个分句一个）驱动口型，不做手势，不使用服务端短语。
- **触摸与姿势仲裁**：每个命中部位对应固定反应；外部提示按指令直演；每帧姿势归属仅由通道占用来仲裁。

如需替换以上行为，请实现 `FigureDirection` 并在构造播放器、运行时或数据源时传入。

## 关于 rig 制作工具

从分层图片制作或诊断 rig 的工具（PSD 导入与后处理、图层诊断等）**不在本包实现中**。`./rig` 与 `./rig/node` 仍保留同名导出与完整函数签名，但实际调用时会统一返回错误码为 `rigToolsAbsent` 的 `FigureError`（参数 `tool` 为被调用的函数名；返回 Promise 的函数拒绝，其余同步抛出）。

与此同时，播放既成 rig 包所需的词表、数据类型及校验函数（`isRigManifest`、`isLiveMeropeManifest` 等，转自渲染层 `@myriad-you/figure-player`）均完整保留。

## 开发与检查

环境要求见 `package.json` 中的 `packageManager`（pnpm）与 `engines`（Node >= 22.2）：

```sh
pnpm install --frozen-lockfile
pnpm check
```

`pnpm check` 会依次运行 lint、类型检查、导入边界检查（`scripts/boundaries.mjs`）以及单元测试（包含默认方向的黄金帧哈希校验，基准在 `src/golden/hashes/`）。

## 许可

本包自当前拆出版本起采用 **Apache-2.0** 许可，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。此前以 AGPL-3.0-only 发布的旧版本提交仍可按原许可检出使用。驱动参数命名与 rig 格式源于 Anime2.5DRig（MIT），完整署名与许可全文见 [NOTICE](NOTICE)；各第三方依赖均沿用其自身许可。
