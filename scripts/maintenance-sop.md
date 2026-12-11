# 若者言葉辞典 长期维护 SOP

## 1. 新词补充（每季度）

- **触发**：每季度第一个月第 1 周。
- **来源**：モデルプレス流行語大賞 / 渋谷トレンドリサーチ / 新語・流行語大賞 官方。
- **执行**：
  1. 抓候选 → 去重 → 按 `scripts/batch-template.md` 建 batch。
  2. 每条必须：2 来源、era+eraConfidence、中文释义被日文原释义支撑、例句 ≤30 字。
  3. 先 `node scripts/validate.mjs`，再 `node scripts/qa-check.mjs <batch>`。
- **判定**：validate 0 错误、QA 0 不备、10% 抽样语义通过。
- **失败**：单条失败回 batch 修；来源只有 1 条的不入库；scope 判 general 的直接丢弃并在 `scope-review.json` 记原因。

## 2. 来源健康度（每周）

- **触发**：每周一。
- **执行**：遍历 `src/data/words.json` 的 `sources[].url`，逐个 HEAD/GET；非 200 或超时 >10s 记入 `scripts/source-health.json`。
- **判定**：非 200 条目进入告警清单；连续 2 周失败的来源人工替换。
- **失败**：整站 404 的来源先保留数据，标记 `status: "source_down"`，下一季度换源；不直接删词。

## 3. /hot/ 榜单更新（每月）

- **触发**：每月 1 日。
- **依据**：`latest` 取最近 30 天新入库 + SNS 讨论度；`popular` 取站内 tags 覆盖 + 日常使用频率。不是搜索量。
- **执行**：更新 `src/data/heat.json`，`latest`/`popular` 各 20 条；跑 `node scripts/validate.mjs` 和 build。
- **判定**：slug 必须存在、无重复、每榜 20 条。
- **失败**：slug 不存在则回退上个月榜单并记录。

## 4. 数据校验（每次合并前）

- **触发**：每个 PR 合并前。
- **执行**：
  ```
  node scripts/validate.mjs
  node scripts/qa-check.mjs <本波 batch...>
  ASTRO_TELEMETRY_DISABLED=1 npm run build
  ```
- **判定**：validate 0 错误、QA 0 不备、build 成功、related max ≤10。
- **失败**：阻止合并；按错误逐条修 batch/words，不绕过校验。validate 新增规则必须先补测试样例再合并。

## 5. dialogue / 风险字段（按批）

- **触发**：热词层新增时。
- **执行**：优先给有真实对话场景的词写 dialogue；说明性/标题/无对话语境的词保持 fallback，并在排除清单写理由。
- **判定**：同一句日文不得跨词条复用；3 轮以上和我提问开头的比例保持；risk=注意/失礼 的对话用法不得违背 risk_note。
- **失败**：写不出自然对话的词直接进排除清单，不硬凑。
