# 2026-11-30 识图渠道调研

使用独立渠道凭证请求 OpenAI 兼容接口；每次随机排列四色图片的四个象限，要求按位置回答。连续两张均正确记为通过。图片由脚本本地生成，不包含真实用户数据。结果仅证明测试时对应请求链路可完成此任务；响应中的模型名可能是别名，不能证明原生视觉或排除网关后端映射。错误、限流、超时和答案不匹配均为未确认，不代表不支持。

## GOAT（AxonHub GOAT 凭证）

现有页面 45 个去重 ID，14 个通过：

- `Qwen/Qwen3.8-Flash`, `z-ai/glm-5.3-flash`, `minimax/minimax-m3.1-flash`, `xiaomi/mimo-v2.6-flash`, `deepseek/deepseek-v4.1-flash`, `Qwen/Qwen3.7-Plus`, `deepseek/deepseek-v4-flash-vision-exp`, `Qwen/Qwen3.8-Max`, `MiniMaxAI/MiniMax-M3`, `moonshotai/Kimi-K2.5`, `moonshotai/Kimi-K2.6`, `moonshotai/Kimi-K2.7-Code`, `moonshotai/Kimi-K2.7-Code-Highspeed`, `moonshotai/Kimi-K3`。

其余 31 个未确认；其中部分返回 400、403、422 或答错，不能推断不支持。页面别名共享 ID 的，应分别核对网关映射。上游对 [DeepSeek V4 Flash Vision](https://commandcode.ai/models/deepseek-v4-flash-vision-exp) 有明确视觉描述；[Command Code Vision 文档](https://commandcode.ai/docs/vision)指出其客户端也可能使用额外视觉工具，不能将客户端功能等同于接口模型原生视觉。

## WorkBuddy（New-API WorkBuddy 凭证）

现有页面 20 个 ID，以下 13 个通过（包括单线程复测）：

- `deepseek-v4-pro`, `deepseek-v4.1-flash`, `kimi-k3.1-pro`, `amd/deepseek-v4-pro`, `deepseek-v3`, `deepseek-chat`, `deepseek/deepseek-v4-pro`, `glm-5.3`, `glm-5.3-flash`, `glm-5.2`, `minimax-m3.1-flash`, `step-5-preview`, `mimo-v2.6-pro`。

其他 7 个未确认：`tyy/deepseek-v4-pro`, `deepseek/deepseek-v4.1-flash`, `kimi-k3-1`, `kimi-k2.8-preview`, `hy4std`, `hy4flash`, `space-bunny`。首轮多次 429，复测仍有超时或 503。初测 `minimax-m3.1-flash` 已通过，后续复测再次通过。`deepseek-v3`、`deepseek-chat`、`amd/deepseek-v4-pro` 及 `deepseek/deepseek-v4-pro` 的响应模型名均为 `deepseek-v4-pro`，不要将结果解释成原始模型的固有能力。

## Trae 国服（AxonHub Trae 凭证）

25 个目录模型中 16 个通过：

- `Seed-Code`, `DeepSeek-V4.1-Flash`, `GLM-5.3-Flash`, `GLM-5.3-FlashX`, `Kimi-K3`, `MiMo-V2.6-Flash`, `MiMo-V2.6-Pro`, `MiniMax-M3`, `Qwen3.7-Plus`, `Qwen3.8-Flash`, `Qwen3.8-Max`, `Seed-2.1-Pro-0915`, `Seed-2.1-Turbo`, `Seed-Evolving`, `Step-5-Preview`, `GLM-5.2`。

其余 9 个未确认：`Kimi-K2.8-Preview`, `DeepSeek-V4-Flash`, `DeepSeek-V4-Pro`, `GLM-5.3`, `Doubao-1.5-pro`, `Doubao-1.5-thinking-pro`, `DeepSeek-Reasoner（R1）`, `DeepSeek-V3`, `DeepSeek-V3-0324`。其中 `Kimi-K2.8-Preview`、`GLM-5.3` 复测仍为 502；`Seed-Code` 此次通过，推翻此前将一次 502 当作稳定不支持的推断。`GLM-5.2` 虽此前目录未标视觉，这次渠道测试通过；应进一步核实真实后端映射。

## 复现

Node.js 18+：运行 `node scripts/20261130-vision-probe.mjs goat`（也可用 `workbuddy` 或 `trae`），可在渠道名后传入一个或多个模型 ID。通过环境变量 `VISION_BASE_URL`、`VISION_API_KEY` 提供凭证，或用 `VISION_CONFIG` 指向本地 OpenCode JSON、`VISION_PROVIDER` 指定对应 provider。可选 `VISION_OUTPUT` 保存脱敏 JSON、`VISION_CONCURRENCY` 控制并发、`VISION_TIMEOUT_MS` 设置超时。输出不含地址和密钥；避免将凭证写入脚本、命令行参数或提交。

GOAT 和 WorkBuddy 模型 ID 从当前 `ModelHub.vue` 静态清单提取，Trae 使用本次目录快照；上游或站点变更后应重新核对。测试会产生实际请求、可能消耗配额和触发限流。HTTP 200 或一次正确都不算通过。
