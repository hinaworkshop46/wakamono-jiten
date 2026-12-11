# 新增 200 条词条：操作模板

照着这份文档，下一位 worker 或所有者可以在不读旧代码的情况下再扩一波（wave4、wave5…）。
目标不是「凑够数」，而是**每一条中文解释都能被日文原释义支撑**。

---

## 0. 准备

```sh
cd /Users/licht/orca/workspaces/wakamono-jiten/corpus-pipeline
git pull
git checkout -b data/expand-words-wave4

export WAKAMONO_CORPUS=/Users/licht/orca/projects/wakamono-corpus
npm install
npm run validate          # 先确认起点是绿的
```

确认语料目录存在：

```sh
ls "$WAKAMONO_CORPUS/raw/zokugo/all-words.json" \
   "$WAKAMONO_CORPUS/raw/haradaeigo/hara-words-wave2.json"
```

如果语料丢了，见 `$WAKAMONO_CORPUS/README.md` 的「重新抓取」。**不要**把 `raw/` 复制进仓库。

---

## 1. 选词（约 200 条）

先跑候选，看清楚每个词的日文释义再决定收不收。

```sh
# 例：zokugo 1980s / 1990s / 2000s 各挑一些（--limit 是上限，不是必须收满）
node scripts/select-candidates.mjs --source zokugo --era 1990s --limit 60 --out /tmp/cand-zk90.json
node scripts/select-candidates.mjs --source zokugo --era 2000s --limit 80 --out /tmp/cand-zk00.json
node scripts/select-candidates.mjs --source zokugo --era inferred --limit 40 --out /tmp/cand-zk-inf.json

# 例：原田英语 2020–2026 剩余新词
node scripts/select-candidates.mjs --source hara --limit 250 --out /tmp/cand-hara.json
```

选词标准：

1. **有明确日文释义**（`def` 或 `meaning` 至少一句），没有就跳过。
2. **读音可确定**：zokugo 的 `reading` 为空时看 `title` 括号；仍无读音的汉字词跳过，不要猜。
3. **不是现有词的同词异写**：`select-candidates` 已按 canonical key 排过；仍要人眼扫一遍
   `ウソ電 / 嘘電`、`こわ / こわっ` 这类。
4. **年代能落地**：
   - 有四位年份 → `eraConfidence: "exact"`
   - `昭和時代` / `平成時代` → 推定到 `1980s` / `2000s`，`eraConfidence: "inferred"`
   - `江户/明治/大正/－/不明` → 不收（除非你能证明它在 1980s 以后仍作为流行语使用，并在
     overrides 的 nuance 里写清楚）
   - **`era` 只写首次流行年代**；后来回热写 `nuance`/`tags`，不要改 `era`。`first_seen` 是
     复合值（如「1980年代頃（1990年代半ばに普及）」）时，加 `era_basis` 说明取哪个年代。
   - `eraConfidence` 全库必填：有年份→`exact`，只有「〜年代」→`inferred`；`inferred` 允许
     与 first_seen 主年代差 1 个年代，report 会列出。
5. **语感可写**：带歧视、性、暴力、政治敏感的条目可以收，但 `nuance` 必须写清风险；
   拿不准就跳过。站点宁可少一条，不要多一条错一条。

把选中的词整理成一份 **selection JSON**（结构同 `scripts/batches/wave3-selection.json`）：

```json
{
  "zokugo1990": [ { "word": "...", "kana": "...", "romaji": "...", "slug": "...",
                    "kind": "...", "eraRaw": "...", "year": 1993, "inferEra": null,
                    "def": "...", "expl": "...", "url": "..." } ],
  "hara": [ { "word": "...", "kana": "...", "romaji": "...", "slug": "...",
              "gloss": "...", "buzz": "定番", "allowed": "友達同士ならOK",
              "year": 2024, "era": "2020s", "meaning": "...",
              "examples": [{"ja": "...", "en": "..."}], "note": "...", "url": "..." } ]
}
```

最省事的做法：直接把 `select-candidates` 的输出按组拼起来，删掉不要的，改 `slug` 冲突。

保存到：

```
scripts/batches/wave4-selection.json
```

---

## 2. 写中文解释（最重要的一步）

新建：

```
scripts/batches/wave4-overrides.tsv
```

每行一条，**TAB** 分隔，8 栏，空栏也要保留：

```
word<TAB>meaning_zh<TAB>zh_equivalent<TAB>status<TAB>categories<TAB>nuance<TAB>example1_zh<TAB>example2_zh
```

示例（真实行，来自第三波）：

```
駅ナカ	指车站检票口内的商业空间，通常有便利店、书店、餐饮和土特产店。1995 年阪急电铁先在车站开直营便利店，之后各铁路公司跟进。	站内商业区	定番	relation	中性，日本生活常用词。	车站里就有便利店，很方便。	约在站内商业区碰头吧。
```

写作规则：

- **先读 `def` / `meaning`，再写中文**。中文里的每个事实（谁、做什么、什么年代、什么语感）
  都要能在日文释义或 `expl` 里找到依据。找不到依据的细节不要写。
- 一句话解释就够，不要为了凑长度加戏。20–120 字最佳。
- 不认识的词、释义看不懂的词：**跳过**，不要按汉字/词形猜。
- `zh_equivalent` 给一个短中文对应（4–10 字），没有就写 `—`。
- `status` 可留空：builder 会按 `exact 年 / バズ度 / 是否写死语` 推断；明显不合适的再手填。
  来源有 `バズ度` 时优先映射：`今バズり中→旬`、`毎日見る/定番→定番`、`死語・懐かし→死語`、
  `ちょい古→定番 + status_basis`。`first_seen` 早于 2024 的词不要标「旬」，除非
  `status_basis` 写明「2026 回热」。
- `categories` 可留空：builder 按关键词推断。要指定就写 `emotion`、`aizuchi`、`sns`、`relation`，
  多个用逗号。
- `nuance` 可留空：builder 会按 kind / `使っていい相手` 生成风险提示；涉及歧视、性、暴力、
  政治、外貌评价的，**必须手写**，写清「对谁不能说」。
- `example1_zh` / `example2_zh`：原田英语有日文例句，直接翻译这两句；zokugo 没有例句时留空，
  builder 会用分类模板生成。例句要和词义一致，不要写与释义无关的句子。
- **例句要像聊天**：`ja` ≤ 30 字，带口语省略/语气词（`マジ`、`みんな`、`〜じゃん`），
  不要教科书日语（「私は寿司を食べます」）；中文译文也要口语化（「笑死」「好家伙」），
  不要编具体人名/新闻/品牌。字段仍是 `{ja, zh}`，不要加 scene/speaker。
- 同一 `word` 在 TSV 里只能出现一次。带 `・` 的变体（`ブタる・豚る`）写短形式即可，
  builder 会按变体匹配。
- **来源**：新词条至少 2 个来源，其中至少 1 个是词条级页面（不是榜单/列表页）。builder 现在
  自动加 1 条索引来源并标 `sources[].kind = entry/index`；不要把榜单页当唯一来源。
- **added_in**：builder 按 `--prefix` 自动写（如 `wave4`），validator 用它区分新规/历史来源要求。
- **scope**：作品名/角色名标 `scope: "work"`，艺人/选手标 `scope: "person"`；普通名词/动词不收
  （`scope: "general"` 会被 validate 拒绝）。新词先跑 `npm run scope-review`，general 不进入 batch。
- **pos**：只能写 12 个基础词性之一，细分放 `pos_sub`（例：`pos: "名詞", pos_sub: "略語"`）。
- **罗马字**：默认由 kana 生成；纯缩写/英文/符号才写 `romaji_kind`，不要手填英文名
  （`darvish` 应为 `darubisshu`，`twidol` 应为 `tsuidoru`）。

写完先自己扫一遍：**随机抽 10 条，把 `meaning_zh` 和 `def` 并排读**，问自己
「如果我只看到日文释义，会不会写出同样的中文？」不会就改。

---

## 3. 生成 batch

```sh
node scripts/batches/build-wave3.mjs \
  --selection scripts/batches/wave4-selection.json \
  --overrides scripts/batches/wave4-overrides.tsv \
  --prefix wave4 \
  --data src/data/words.json
```

会生成：

```
scripts/batches/wave4-zokugo.json
scripts/batches/wave4-hara.json
scripts/batches/wave4-reused.json   # 没有可复用旧批次时是空数组
```

如果报「overrides が足りません」，按列出的 `word` 补 TSV 再跑。**不要**为了过编译删词，
要么补解释，要么从 selection 里删掉。

---

## 4. QA（两道）

### 4a. 结构 QA

```sh
node scripts/qa-check.mjs scripts/batches/wave4-*.json
```

必须 `不備 0 件`。失败项看 `scripts/qa-fails.json`，改 overrides 后重跑。

### 4b. 语义抽查 10%

```sh
node scripts/qa-check.mjs scripts/batches/wave4-*.json --sample 0.1 --seed 2026
```

输出 10% 的 `JA / ZH` 对照。逐条读：

- 中文是否只说了日文释义支持的内容？
- 有没有把「词形相似」当成词义？
- 年代、语感、冒犯提示有没有和释义冲突？

不通过的条目：

1. 在 `scripts/qa-fails.json` 里记下 slug 和原因（脚本已生成结构失败；语义失败手工追加）；
2. 回 overrides 重写；
3. 重跑 build + QA，直到抽样通过率 100%。

把「抽样 N 条，通过 N 条」写进 PR。

---

## 5. 合并

```sh
node scripts/merge.mjs scripts/batches/wave4-zokugo.json scripts/batches/wave4-hara.json --dry-run
node scripts/merge.mjs scripts/batches/wave4-zokugo.json scripts/batches/wave4-hara.json
```

看输出：

- `+N 追加` 是否接近预期；
- `衝突` 是否都是「同词异写」；打开 `scripts/merge-conflicts.json` 逐条看 `kept` 和分数。
- 如果有「不同词但 reading 相同」被误并，改 selection 的 slug/word 或先手工拆开。

---

## 6. 校验 + 统计

```sh
node scripts/validate.mjs
node scripts/report.mjs --baseline /path/to/words-before.json
```

`validate` 必须 0 错误。`report` 里重点看：

- 总数是否达到本轮目标；
- `1980s` / `1990s` 是否有内容；
- `缺字段` 是否为空（`related` 允许为空数组，但要知道）；
- `canonical key 重複` 是否为 0；
- 新增条目的 `exact / inferred` 比例。

把报告输出贴进 PR。

---

## 7. 构建

```sh
ASTRO_TELEMETRY_DISABLED=1 npm run build
```

必须成功。然后抽查：

```sh
ls dist/era/1980s/index.html dist/era/1990s/index.html
grep -o '3,055' dist/index.html | head
```

> 不要改 `src/pages/words/index.astro` 的分页/搜索索引结构（另一个 worker 的分支）。
> 1,200 条时构建仍然很快（第三波 1,255 页约 1.3s）；如果以后明显变慢，只在报告里说明。

---

## 8. 提交 PR

分支：`data/expand-words-wave4`

PR 描述至少写：

1. 新增条数（before → after）；
2. 年代 / 状态分布；
3. `validate` 输出；
4. `report` 输出；
5. QA 抽样通过率（N/N）；
6. 已知问题 / 下一步（例如 related 待补、某类词没收）；
7. 是否动过页面结构（应为「没有」）。

---

## 检查清单（复制到 PR）

- [ ] 语料只在 `/Users/licht/orca/projects/wakamono-corpus`，没有进 git
- [ ] 每条都有 `sourceUrl`、`kana`、`romaji`、`pos`、`meaning_zh`、`meaning_ja`、`nuance`、`era`、`status`
- [ ] `meaning_zh` 全部来自日文释义改写，没有看词形猜
- [ ] `eraConfidence`：精确年 = exact，昭和/平成推定 = inferred
- [ ] `era` 等于 `first_seen` 主年代；复合值有 `era_basis`；回热没有改 era
- [ ] `status` 与来源 `buzz` 一致；2024 前不标旬，回热有 `status_basis`
- [ ] 新词条 ≥2 来源，其中 ≥1 个 `kind: "entry"` 词条级页面
- [ ] 罗马字由 kana 生成；缩写/英文有 `romaji_kind`
- [ ] 例句 ≤30 字、口语化，中文译文也口语化
- [ ] `pos` 全部为日文词性，没有「名词/感叹词」混写
- [ ] 1980s / 1990s/ 页面有内容
- [ ] `npm run validate` 0 错误
- [ ] `node scripts/qa-check.mjs ...` 不備 0
- [ ] 10% 抽样通过率 100%
- [ ] `ASTRO_TELEMETRY_DISABLED=1 npm run build` 成功
- [ ] 没有改 `src/pages/words/index.astro` / `words.astro`
- [ ] `scripts/merge-conflicts.json`、`qa-fails.json` 没有未处理的异常

---

## 常见坑

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| builder 报 `overrides が足りません` | TSV 缺词或 word 写法不一致 | 按报错补；带 `・` 的写短形式 |
| merge `+N` 比预期少 | 与已有词 canonical 重复 | 看 `merge-conflicts.json`，确认是不是同词异写 |
| `slug` 重复 | 两个词读音相同 | 在 selection 里改 slug，merge 也会自动加 `-2` |
| `meaning_ja が短すぎる` | zokugo 的 def 只有一两个词 | builder 会自动补「…を指す俗語。」；仍不够就手写日文释义 |
| `era` 与 first_seen 不一致 | 把回热/现在还在用当成首次流行 | 改回 first_seen 主年代；回热写 nuance/tags，复合值加 `era_basis` |
| `romaji` 校验失败 | 手填了英文名/缩写 | 用 kana 生成；纯缩写/英文写 `romaji_kind` |
| `status` 与 buzz 不一致 | 凭印象标旬/定番/死语 | 按 buzz 映射；ちょい古/回热写 `status_basis` |
| 新词条来源不足 2 条 | 只放了词条页 | 再加 1 条索引/佐证，`kind` 标 `entry` / `index` |
| `examples.ja` >30 字 | 写了完整书面句 | 改成一条 LINE 能放下、带口语的说法 |
| 1980s 页面空 | `eras.js` 没有 1980s 或没有词 | 已加 `1980s`；确认本轮有 `era: "1980s"` 的词 |
| Astro 构建报 `EPERM ~/Library/Preferences/astro` | telemetry 写用户目录 | `ASTRO_TELEMETRY_DISABLED=1 npm run build` |
| 中文解释被 QA 判「日文混入」 | 整段照抄日文释义 | 改写成中文，只保留必要的日语词 |
