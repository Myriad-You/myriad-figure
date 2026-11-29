# Myriad figure

Myriad 的 2.5D 形象的机制：在浏览器里演一套 rig 的运行时。她做什么、什么时候做（方向）只经一个接口问，包里带一份简单的默认方向；从分层的图做出 rig 的工具不在包里。

> **预发布，接口不稳定。** 入口里的名字和形状随时可能改。

## 是什么

- **渲染层**来自依赖 [`@myriad-you/figure-player`](https://github.com/Myriad-You/myriad-figure-player)（MIT）：舞台、网格变形、头壳转头、头发和胸的物理、WebGL 绘制、触摸命中。
- **运行时**（`anime25drig/`、`motion/`、`singing/`、`speech/`、`interaction/`、`events/`、`performance/`）把行为、说话、唱歌、导演的姿势和触摸合成为每帧的驱动参数，交给舞台。它要决定「做什么、什么时候做」的地方，都只经 `src/figureDirection.ts` 的接口 `FigureDirection` 问一个方向。
- **通道、错误、记录**：页面为它演的那个形象建一个 `FigureChannel`，表演、说话、状态、对方在打字都派发在这条通道上；报错是带错误码和参数的 `FigureError`，消息是英文兜底，页面按错误码换成自己的话。

外面只经 `package.json` 的 `exports` 取：`.`、`anime25drig`、`motion`、`events`、`speech`、`singing`、`interaction`、`performance`、`rig`、`rig/node`、`workbench`、`direction`、`internals`、`testing`、`testing/node`。`shared/anime25drig`、`shared/motion`、`shared/speech`、`shared/testing` 是对应入口里不带方向的那部分：只有机制自己的名字，不含接好 `DEFAULT_DIRECTION` 的类和工厂，给自己带方向搭形象的包用。

## 默认方向

`direction` 入口给出 `FigureDirection` 和 `DEFAULT_DIRECTION`（`src/defaultDirection/`）。没有给别的方向时，播放器、运行时、音乐和说话来源都用它。每样都是一条固定的简单规则：

- 闲时动作固定轮转，隔 4–7 s；目光定时往一边看一下再看回来，只动眼和头。
- 思考时一个固定的姿势：眼往上、往一边，头不低。
- 倾听：对方打字时一个 `listen` 提示一直留着，停打 2.5 s 后放开。
- 站姿不分心情，一种中性的；不说话时嘴角在心情过 60 时微微一翘。
- 唱歌一个固定的动势，每个锁定的拍点头一次；跟音乐：停着就静，有歌词的句子在唱，其余在听。
- 说话只用页面按音频对齐的韵律里的重音（`alignTextProsody` 每个分句一个），不做手势、不用服务端短语。
- 触摸每个部位一种反应；提示照指令演；每帧谁占姿势只看通道归属。

要换一个方向，实现 `FigureDirection` 交给播放器和运行时。

## 没有 rig 工具

导入 PSD、诊断 rig 这些工具不在这个包里。`rig` 和 `rig/node` 照样给出它们的名字和调用形状，调用就以错误码 `rigToolsAbsent` 的 `FigureError` 失败（参数 `tool` 是被调的名字）：返回 promise 的拒绝，其余的抛出。rig 的词表和检查（`isRigManifest`、`isLiveMeropeManifest` 等，来自渲染层）、工具收和给的类型都照样有，播放现成的 rig 包不需要这些工具。

## 开发

需要 `package.json` 里 `packageManager` 和 `engines` 写的 pnpm 和 Node。

    pnpm install --frozen-lockfile
    pnpm check

`pnpm check` 跑 lint、类型检查、界限检查（`scripts/boundaries.mjs`）和单元测试，其中有默认方向的黄金帧（`src/golden/hashes/`）。

## 许可

Apache-2.0，见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。之前以 AGPL-3.0-only 发布过的版本仍按 AGPL-3.0-only 可得。驱动参数和 rig 格式来自 Anime2.5DRig（MIT），署名和许可全文在 NOTICE 里。依赖各按自己的许可。
