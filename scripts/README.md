# scripts/ — 词库流水线

这个目录把「从语料挑词 → 写中文解释 → 合并 → 校验 → 统计 → QA」固化成可重复执行的命令。
语料本身不在仓库里，放在 `/Users/licht/orca/projects/wakamono-corpus/`（见该目录 README）。

> 原则：中文解释必须来自日文原释义的改写，**不允许看词形猜意思**。
> 第三波的已知反例：モナキ（误写成「感动到快哭了」，实为 2026 出道四人组）、
> ボンドロ（误写成「沉迷到无法自拔」，实为立体水滴贴纸）。这类条目会被 QA 挡下或人工重写。

## 目录

```
scripts/
  normalize.mjs           canonical key / 表记ゆれ吸収
  select-candidates.mjs   从语料挑「还没收录」的候选
  merge.mjs               批次 → src/data/words.json（去重、冲突记录）
  validate.mjs            构建前校验（新规则都在这里）
  qa-check.mjs            结构 QA + 10% 抜き取りレビュー出力
  scope-review.mjs        全库准入判定（slang/work/person/general，basis 引用 kind/era/buzz）
  scope-review.json       准入判定结果（27 条 general 已删除）
  converge-tags.mjs       tags 收敛为固定 20 个日文标签
  tags-mapping.json       旧 tag → 新 tag / dropped 映射与分布
  tags-report.md          tags 最终分布报告
  rebuild-related.mjs     related 全库重算（语义 tags / 同年代+分类，cap 50）
  related-report.json     related 分布检查报告（自动生成，已 gitignore，不入库）
  wave4-report.md         wave4 250 条统计/抽样/可收池报告
  wave5-report.md         wave5 250 条统计/可收池报告
  wave6-report.md         wave6 250 条统计/可收池报告
  wave7-report.md         wave7 250 条统计/年代对比/可收池报告
  wave8-report.md         wave8 250 条统计/年代对比/可收池报告
  wave9-report.md         wave9 250 条统计/年代对比/可收池报告
  wave10-report.md        wave10 1990s 修复报告（净增 25）
  wave10b-report.md       wave10b 243 条统计
  wave11-report.md        wave11 新語・流行語大賞 C 源 10 条
  wave12-sources.json     wave12 补第二来源的 80 条清单
  wave12-report.md        wave12 单一来源回填报告
  wave13-sources.json     wave13 补第二来源的 80 条清单
  wave13-report.md        wave13 报告
  wave13b-report.md       wave13b 报告（48 新增 + 52 来源回填 + 池估算核对）
  wave14-report.md        wave14 dialogue 60 条 + risk + 单一来源回填
  wave15-report.md        wave15 dialogue 60 条 + 单一来源 100 条
  wave16-report.md        wave16 dialogue 60 条 + 单一来源 80 条
  wave17-report.md        wave17 dialogue 80 条 + 单一来源 80 条
  wave18-report.md        wave18 dialogue 120 条 + 单一来源清零
  wave19-report.md        wave19 第一波 dialogue 60 条
  wave19-final-report.md  wave19 最终报告（500 条 / 热词层 437）
  wave19-exclusions.json 热词层 63 条排除清单
  maintenance-sop.md     长期维护 SOP
  report.mjs              总数/年代/状态/来源/缺字段/重复统计
  lib/romaji.mjs          かな → ローマ字、slug
  batches/
    wave3-selection.json  第三波 472 条候选（输入快照）
    wave3-overrides.tsv   第三波中文解释/短缩语/例文（人工撰写）
    build-wave3.mjs       用 selection + overrides 生成下面的 batch
    wave3-zokugo.json     242 条 zokugo 新词条
    wave3-hara.json       230 条原田英语新词条
    wave3-reused.json     59 条第二波已生成、但尚未合并的 1980s 词条
    wave4-selection.json  第四波 250 条原田候选（输入快照）
    wave4-overrides.tsv   第四波中文解释/例文（人工撰写）
    wave4-hara.json       250 条原田英语新词条
    wave5-selection.json  第五波 250 条原田候选（输入快照）
    wave5-overrides.tsv   第五波中文解释/例文（人工撰写）
    wave5-hara.json       250 条原田英语新词条
    wave6-selection.json  第六波 250 条原田候选（输入快照）
    wave6-overrides.tsv   第六波中文解释/例文（人工撰写）
    wave6-hara.json       250 条原田英语新词条
    wave7-selection.json  第七波 250 条（hara 103 + zokugo 147）
    wave7-overrides.tsv   第七波中文解释/例文（人工撰写）
    wave7-hara.json       103 条原田新词条
    wave7-zokugo.json     147 条 zokugo 2000s 新词条
    wave8-selection.json  第八波 250 条（hara 70 + zokugo 180）
    wave8-overrides.tsv   第八波中文解释/例文（人工撰写）
    wave8-hara.json       70 条原田新词条
    wave8-zokugo.json     180 条 zokugo 2000s 新词条
    wave9-selection.json  第九波 250 条（hara 84 + zokugo 166，全部 exact）
    wave9-overrides.tsv   第九波中文解释/例文（人工撰写）
    wave9-hara.json       84 条原田新词条
    wave9-zokugo.json     166 条 zokugo 2000s 新词条
    wave10-new.json       12 条 1990s 新增（exact 6 + inferred 6）
    wave10-redate.json    13 条 2000s→1990s 改判依据
    wave10b-selection.json 第十波b 250 条候选（zokugo 200 + 原田 50）
    wave10b-overrides.tsv 第十波b 中文解释（人工）
    wave10b-zokugo.json   193 条 zokugo 新词条
    wave10b-hara.json     50 条原田新词条
  validate-words.mjs      旧路径兼容 wrapper（内部 import validate.mjs）
  batch-template.md       「新增 200 条」的操作手册
  merge-conflicts.json    最近一次 merge 的冲突记录（自动生成，已 gitignore，不入库）
  qa-fails.json           最近一次 QA 的不通过清单（自动生成，已 gitignore，不入库）
```

## 依赖与语料路径

```sh
cd /Users/licht/orca/workspaces/wakamono-jiten/corpus-pipeline
npm install

# 语料默认在 /Users/licht/orca/projects/wakamono-corpus
# 不在默认位置时：
export WAKAMONO_CORPUS=/path/to/wakamono-corpus
```

## 1. normalize.mjs — canonical key

用于去重和冲突检测。规则：

1. NFKC（全角英数 → 半角、半角カナ → 全角）
2. 小写化
3. 箭头 `⇒ → => ->` 之后丢弃（`うざ ⇒ うざい` → `うざ`）
4. 去空格、中黑、括号、引号、句读、斜杠等符号
5. 片假名 → 平假名（ウソ電 / うそでん 的假名部分统一）
6. 去长音符 `ー`
7. 同一字符连续 3 个以上压成 1 个（`すごーーい` → `すごい`）
8. 末尾 `っ` **不**折叠（`こわ` 与 `こわっ` 是两条词）

```sh
node scripts/normalize.mjs "スゴーーい" "すごい"
node scripts/normalize.mjs --json "モナー"
node scripts/normalize.mjs --file candidates.txt
```

输出 `canonicalKey<TAB>原词`，或 JSON（含 `variants`）。

## 2. select-candidates.mjs — 挑候选

从 zokugo / 原田英语语料里挑出「现有 `words.json` 里没有」的词，输出成 batch 素材 JSON。

```sh
# zokugo 1980 年代（含昭和推定，注意看 inferEra 字段）
node scripts/select-candidates.mjs --source zokugo --era 1980s --limit 100 --out /tmp/zk80.json

# zokugo 2000 年代
node scripts/select-candidates.mjs --source zokugo --era 2000s --limit 80 --out /tmp/zk2000.json

# zokugo 只有【年代】栏、需要推定 decade 的词
node scripts/select-candidates.mjs --source zokugo --era inferred --limit 80 --out /tmp/zk-inf.json

# 原田英语剩余新词（2020–2026）
node scripts/select-candidates.mjs --source hara --limit 230 --out /tmp/hara.json
```

规则：

- 已有词按 `word` / `kana` 的 canonical key 排除，避免重复。
- zokugo 的 `reading` 为空时，从 `title` 的括号里取读音；再不行且词本身是假名才用词本身。
- `era` 能解析出四位年份 → 精确；`昭和` / `平成` → 推定；`江户/明治/大正/－/不明` → 跳过。
- 原田英语按词页正文解析：短释义、バズ度、広まった時期、日文释义、例句、注意。
- 输出只是素材，**不会**自动进词库。

## 3. build-wave3.mjs — 生成 batch

读取：

- `scripts/batches/wave3-selection.json`（候选快照）
- `scripts/batches/wave3-overrides.tsv`（人工中文解释）

生成：

- `wave3-zokugo.json`
- `wave3-hara.json`
- `wave3-reused.json`

```sh
node scripts/batches/build-wave3.mjs
# 或 npm run build:wave3
```

overrides TSV 列（`<TAB>` 分隔，空栏也要保留）：

```
word  meaning_zh  zh_equivalent  status  categories  nuance  example1_zh  example2_zh
```

- `status` / `categories` / `nuance` / 例文中文都可留空：builder 会按年代、kind、バズ度、`使っていい相手` 自动补。
- `categories` 用逗号分隔：`emotion,aizuchi,sns,relation`。
- 只要 `meaning_zh` 为空，builder 会报「overrides 不足」并退出，不会生成半成品。

## 4. merge.mjs — 并入 words.json

```sh
node scripts/merge.mjs scripts/batches/wave3-zokugo.json --dry-run   # 先看数量
node scripts/merge.mjs scripts/batches/wave3-zokugo.json scripts/batches/wave3-hara.json
```

行为：

- 只按 **word** 的 canonical key 判断重复。读音相同但词形不同的词（ニキ / 二季）**不会**被合并；
  表记ゆれ（片假名/平假名、长音、中黑）由 normalize 吸收。
- 冲突时比较字段充实度，**保留更全的一条**，缺的字段从另一条补。
- 保留已有 slug（不破坏 URL）；新 slug 冲突时自动加 `-2`、`-3`。
- 冲突写 `scripts/merge-conflicts.json`。
- 写入用临时文件 + rename，避免写坏。

## 5. validate.mjs — 构建前校验

`npm run validate` / `npm run build` 的 `prebuild` 都会跑它。必须全部通过：

- `sourceUrl` 是 http(s) URL
- `meaning_zh` 非空且 ≥ 4 字
- `era` ∈ `1980s / 1990s / 2000s / 2010s / 2020s / 2026`
- `status` ∈ `旬 / 定番 / 死語`
- `slug` 唯一
- `kana`（读音）非空
- `eraConfidence` 全库必填：有年份→`exact`，只有「〜年代」/推定→`inferred`
- `era` 必须等于 `first_seen` 解析出的主年代；`inferred` 允许 ±1 个年代并在 report 列出；复合值/早于 1980s 需 `era_basis`
- `status`：来源 `buzz` 映射（今バズり中→旬、毎日見る/定番→定番、死語・懐かし→死語、ちょい古→定番+`status_basis`）；`first_seen` 早于 2024 不得标旬，除非 `status_basis`
- `romaji` 必须等于 kana 生成值；缩写/英文/符号写 `romaji_kind`
- `pos` 统一为日文词性，禁止「名词/感叹词」等简体混写
- `examples[].ja` ≤ 30 字，像聊天里会说的话
- 新词条（有 `added_in`）至少 2 个来源，至少 1 个 `kind: "entry"` 的词条级页面
- `scope` 只能是 `slang/work/person/net/sns`；`general` 普通词不允许入库
- `pos` 必须是 12 个基础词性之一（名詞/動詞/形容詞/形容動詞/副詞/感動詞/接尾辞/慣用句/フレーズ/擬音語/方言/顔文字）；细分写 `pos_sub`
- 原有规则：categories / examples / sources / related / tags / romaji / slug 格式 / related 指向存在 slug / heat.json
- 历史 670 条单一来源不一次性补齐，`report.mjs` 会输出「历史单一来源」计数

canonical key 重复只警告，不挡构建（手编辑漏网时可见）。

## 6. qa-check.mjs — QA 闸门

```sh
node scripts/qa-check.mjs scripts/batches/*.json
node scripts/qa-check.mjs scripts/batches/*.json --sample 0.1 --seed 2026
node scripts/qa-check.mjs scripts/batches/*.json --verdicts scripts/qa-verdicts.json
```

结构检查：必填字段、`meaning_zh` ≥ 20 字、不是日文释义拷贝、无 TODO/待补、日文假名占比不超过 55%、examples/sourceUrl 完整。

支持信号：把日文释义里的片假名/汉字词与中文解释比对，低于阈值只提示人工看，不直接判失败。

输出 `scripts/qa-fails.json`。有失败时退出码 1。

语义判定（「中文是否被日文原释义支撑」）需要人读。`--sample 0.1` 会按 seed 抽 10% 打印
`JA / ZH` 对照，照着读一遍；不通过的手工改 overrides TSV 后重跑。第三波的抽样结果见
`.github/PULL_REQUEST_TEMPLATE` 或 PR 描述。

## 6.5 scope-review.mjs — 全库准入判定

```sh
npm run scope-review
```

按「只收若者言葉/ネット用語/SNS語/JK語/年度流行語；作品/人物可收但标 scope」的规则，给全库每条
词一个 verdict（`slang / work / person / general`）、`basis`、`recommendation`，输出
`scripts/scope-review.json`。

`basis` 必须引用具体字段：
- zokugo：`kind=… / era=… / source=zokugo-dict.com`
- 原田英语：`buzz=… / first_seen=… / pos=… / source=haradaeigo.com`
- work/person：`scope=work/person / …`
- general：写清一般词/惯用句/社会用语的依据

当前 3,103 条：slang 3,085 / work 14 / person 4；已删 27 条 general（见 `removed`）。
`むかつく` 按协调者指示保留为 slang。

## 6.6 tags / related 维护

```sh
node scripts/converge-tags.mjs
node scripts/rebuild-related.mjs
```

- `tags` 只允许固定 20 个日文标签（人間関係/感情/評価/煽り/自嘲/相づち/恋愛/仕事/学校/外見/ファッション/SNS/ネット用語/ミーム/推し活/ギャル語/JK語/略語/方言/決まり文句），每词 0–3 个；对不上就不打，不硬凑。
- 旧 796 个 tag 的映射见 `tags-mapping.json`；602 个无合适语义的 tag 直接 dropped。
- `related` 全库重算：同 categories 且共享 ≥2 tags，或同 era + 同 categories；每词 2–3 条，任一目标被关联 ≤50 次。
- `related-report.json` 输出 max indegree、top targets、每词条数分布；超过 50 会直接失败。

## 7. report.mjs — 统计

```sh
node scripts/report.mjs
node scripts/report.mjs --json
node scripts/report.mjs --baseline /Users/licht/orca/projects/wakamono-corpus/snapshots/words-final.json
```

输出：总数、年代分布、status 分布、分类、来源 host、eraConfidence、缺字段、canonical 重复、
`meaning_zh` 长度 min/median/max；带 `--baseline` 时给出新增数与 exact/inferred 拆分。
质量段还会输出：单一来源（历史/新规）、新规两条来源、era 矛盾、inferred 年代偏移、
例句 >30、pos 混用、scope 分布、scope-review 的 general/removed，以及从语料粗估的「可收池」
（zokugo 现代 + 原田剩余），并减去已删 general 给出「过滤后可收」粗估（当前 2,352）。

## 典型一轮（新增 200 条）

见 `scripts/batch-template.md`。核心顺序：

```sh
node scripts/select-candidates.mjs ... --out /tmp/cand.json
# 人工读日文释义，写 overrides.tsv
node scripts/batches/build-wave3.mjs          # 或按模板复制一份 build
node scripts/qa-check.mjs scripts/batches/wave3-*.json --sample 0.1
node scripts/merge.mjs scripts/batches/wave3-*.json --dry-run
node scripts/merge.mjs scripts/batches/wave3-*.json
node scripts/validate.mjs
node scripts/report.mjs --baseline <本轮前的 words.json>
ASTRO_TELEMETRY_DISABLED=1 npm run build
```

## 注意

- `src/pages/words/index.astro` 的分页/搜索索引结构由另一个 worker 负责，**不要在本流水线里改**。
- `words.astro`（如果后续分支出现）同理。
- 构建在本机需要 `ASTRO_TELEMETRY_DISABLED=1`，否则 Astro 会尝试写 `~/Library/Preferences/astro`。
- 语料有版权，只把改写后的中文/短日文释义放进 `src/data/words.json`，不要把 `raw/` 整段复制进仓库。
