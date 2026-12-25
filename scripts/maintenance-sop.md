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

## 3. /hot/ 榜单维护

月更自动化保持停用。以下为获准维护时的手工核对步骤。

1. 最新热词只维护 `src/data/trends.json`。核对最终原文、标题、日期、传播群体和具体的使用或扩散证据。内部榜注应注明可包含节目、粉丝等特定圈层，日期指有证据支持的传播时段，不能推断为全网峰值。收录、编辑、发稿、首见和投票日期都不能直接替代。页面只展示热词，时间留作排序依据。
2. 在 `sources` 登记稳定键、title、HTTPS url 和 YYYY-MM-DD 格式的 published 或 updated。逐条核读正文，程序仅校验结构和日期。每条 `waves` 写词库 slug、period、非空 basis、来源键数组 sources。新一轮追加，精度修正改原条，同词同段不重复，确有回潮才设 revival 为 true。至少一份证据的发表或更新日须覆盖时段起点或晚于该起点。未知或未来时段不要填入。
3. period 支持 YYYY、YYYY-H1/H2、YYYY-Q1 至 Q4、YYYY-MM 和 YYYY-spring/summer/autumn/winter。按起始月倒序，四季按 3/6/9/12 月起，冬季归开始年。同起点先短时段，同段按 slug；同词取最近一轮，去重后最多 20 条，不凑数，不以热度补位。没有自动过期机制，复查旧波次是否仍适合列入。
4. `src/data/heat.json` 仅维护常用榜 popular 和对应 updated，按日常使用情况独立审核并保留编辑顺序。仅改最新热词时不动常用榜。旧 latest 字段已移除，重新写入会使校验失败。
5. 运行 `npm run validate` 查看两个榜单的预计展示数量和完整顺序，再运行 `npm run build`。默认构建先执行校验和排序测试，再在 postbuild 核首页今日词、两组前五、完整榜和 JSON-LD。按同一 BASE_PATH 和 SITE_URL 构建前后版本，对照两份输出及页面，记录新增、退出、位次变化和不变项。若仅补证、被较新波次覆盖或低于截断位置，明确记录“展示未变”。校验通过本身不证明榜单变化。错误时停止交付并修正对应来源、波次或模板。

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
