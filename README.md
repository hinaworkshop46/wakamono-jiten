# 日本流行語ミニ辞典 / 日本流行语小辞典

为中文读者编写的日本流行语辞典。每个词都有日文原词、读音、中文意思、中文网络语对照、真实语感和出处。

当前词库 **3,103 条**（1980s 360 / 1990s 297 / 2000s 752 / 2010s 1089 / 2020s 491 / 2026 114）。

Astro 5 静态站，无 React/Vue/Svelte 集成，无 CSS 框架，零外部请求。

## 技术栈

- Node.js 24 + npm
- Astro 5（`output: "static"`）
- sitemap 由 `src/pages/sitemap-*.xml.js` 自前生成（按 45,000 URL/文件分段，不依赖插件）
- 手写 CSS（CSS 变量 + 单个 `src/styles/global.css`）

## 本地开发

```sh
npm install
npm run dev
```

默认地址 `http://localhost:4321/wakamono-jiten/`。如果不想带子路径：

```sh
BASE_PATH= npm run dev
```

## 构建

```sh
npm run build
```

构建前会自动运行 `prebuild`：`scripts/template-audit.mjs` → `scripts/validate-templates.mjs` → `scripts/validate.mjs`，
生成模板审计数据并校验 `src/data/words.json`；不通过则构建失败并指出具体词条与字段。

> 本机 Astro telemetry 会尝试写 `~/Library/Preferences/astro`。如果构建报 `EPERM`，用
> `ASTRO_TELEMETRY_DISABLED=1 npm run build`。

单独跑校验：

```sh
npm run validate
```

预览构建产物：

```sh
npm run preview
```

默认预览地址 `http://localhost:4321/wakamono-jiten/`。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SITE_URL` | `https://hinaworkshop46.github.io` | 站点源（协议 + 域名），用于 canonical、OGP、JSON-LD、sitemap |
| `BASE_PATH` | `/wakamono-jiten` | 子路径前缀；设为空字符串表示部署在根域 |

站内链接统一由 `src/lib/site.js` 的 `withBase()` 拼接前缀，因此换到自建域名（`BASE_PATH=`）时不需要改页面代码。

```sh
SITE_URL=https://example.com BASE_PATH= npm run build
```

## 部署

仓库内含 `.github/workflows/deploy.yml`：push 到 `main` 时执行 `npm ci && npm run build`，上传 `dist` 为 Pages artifact，再由 `actions/deploy-pages` 发布。

工作流读取仓库变量（Settings → Secrets and variables → Actions → Variables）：

- `SITE_URL`（缺省 `https://hinaworkshop46.github.io`）
- `BASE_PATH`（缺省 `/wakamono-jiten`）

首次使用前需要在仓库 Settings → Pages 把 Source 设为 **GitHub Actions**。本仓库不会自动开启 Pages，也不会自动合并 PR。

## 路由

| 路径 | 内容 |
| --- | --- |
| `/` | 首页：搜索、今日热词、最新 / 常用热词榜、分类与年代入口 |
| `/words/` | 全部词条列表：按五十音行分组、每页 100 条分页；顶部有搜索与分类/状态/年代/五十音筛选 |
| `/words/<slug>/` | 词条页（读音、中文意思、网络语对照、语感、例文、出处、相关词） |
| `/kana/<row>/` | 五十音行页：`a` / `ka` / `sa` / `ta` / `na` / `ha` / `ma` / `ya` / `ra` / `wa` / `other` |
| `/era/<era>/` | 年代页：`1980s` / `1990s` / `2000s` / `2010s` / `2020s` / `2026` |
| `/c/<category>/` | 分类页，固定 4 个：`emotion` / `aizuchi` / `sns` / `relation` |
| `/2026/` | 跳转存根（`noindex, follow`），canonical 指向 `/era/2026/` |
| `/hot/` | 热词榜：最新 / 定番两个标签页 |
| `/status/<alias>/` | 状态页：`shun` / `teiban` / `shigo` |
| `/tag/<tag>/` | 标签页：20 个固定标签 |
| `/about/` | 关于本站、编辑方针、数据说明 |
| `/search-index/manifest.json` | 构建时生成的搜索分片清单；分片在 `/search-index/<shard>.json`（含 `all.json`） |
| `/sitemap-index.xml` | sitemap 索引；各分区 sitemap 由 `src/lib/sitemaps.js` 生成 |
| `/robots.txt` | 允许全部抓取，指向 sitemap |

## 如何扩充词条

**推荐走仓库内流水线**，不要直接手改 1,000 多条 JSON。完整操作见
[`scripts/batch-template.md`](scripts/batch-template.md)，脚本说明见
[`scripts/README.md`](scripts/README.md)。

语料（zokugo-dict / haradaeigo 抓取结果与各波中间产物）放在仓库外：

```
/Users/licht/orca/projects/wakamono-corpus/
```

该目录有 `README.md` 说明每个文件来源与抓取日期，不参与部署。仓库只保存改写后的词条。

最快的路径：

```sh
node scripts/select-candidates.mjs --source zokugo --era 2000s --limit 80 --out /tmp/cand.json
# 读日文释义、写 scripts/batches/waveN-overrides.tsv
node scripts/batches/build-wave3.mjs --selection ... --overrides ... --prefix waveN
node scripts/qa-check.mjs scripts/batches/waveN-*.json --sample 0.1
node scripts/merge.mjs scripts/batches/waveN-*.json
node scripts/validate.mjs && node scripts/report.mjs
```

如果只要手工补一两条，字段如下：

   ```json
   {
     "slug": "dopagaki",
     "word": "ドパガキ",
     "kana": "どぱがき",
     "romaji": "dopagaki",
     "pos": "名詞",
     "categories": ["sns"],
     "meaning_zh": "……",
     "meaning_ja": "……",
     "zh_equivalent": "多巴胺小鬼",
     "nuance": "……",
     "examples": [{ "ja": "……", "zh": "……" }],
     "first_seen": "2025年頃",
     "era": "2026",
     "status": "旬",
     "sources": [{ "title": "……", "url": "https://example.com/article" }],
     "related": ["sorena"],
     "tags": ["SNS", "推し活"]
   }
   ```

2. 字段规则（由 `scripts/validate.mjs` 强制）：

   - `slug`：唯一，只含 `[a-z0-9-]`，决定词条 URL
   - 必填字符串：`word` / `kana` / `romaji` / `pos` / `meaning_zh` / `meaning_ja` / `zh_equivalent` / `nuance` / `first_seen` / `sourceUrl`
   - `categories`：至少 1 个，只能取 `emotion`、`aizuchi`、`sns`、`relation`（也接受对应的中文表记）
   - `era`：`1980s` / `1990s` / `2000s` / `2010s` / `2020s` / `2026` 之一，决定年代页与首页「最新收录」排序
   - `eraConfidence`（必填）：`exact`（源站有确切年份）/ `inferred`（只有「〜年代」或推定）
   - `era_basis`（可选）：`first_seen` 是复合值、或早于 1980s 时，写明取哪个年代
   - `buzz` / `status_basis`（可选）：原田英语 `バズ度` 与人工复核依据
   - `added_in`（可选）：`wave3` 等批次标记，用于区分新规与历史来源要求
   - `scope`（可选）：`work` / `person` / `slang` / `net` / `sns`；作品/人物必须标，`general` 普通词不入库
   - `pos`：12 个基础词性（名詞/動詞/形容詞/形容動詞/副詞/感動詞/接尾辞/慣用句/フレーズ/擬音語/方言/顔文字）；细分写 `pos_sub`
   - `romaji_kind`（可选）：`acronym` / `english` / `symbol` / `legacy`，用于缩写等不按 kana 生成的形式
   - `tags`：只能取固定 20 个日文标签（人間関係/感情/評価/煽り/自嘲/相づち/恋愛/仕事/学校/外見/ファッション/SNS/ネット用語/ミーム/推し活/ギャル語/JK語/略語/方言/決まり文句），每词 0–3 个（对不上就不打）
   - `related`：2–3 条；同 categories 且共享 ≥2 tags，或同 era + 同 categories；不要按首字母填充
   - `status`：`旬` / `定番` / `死語` 之一，显示在词条页与卡片徽标上
   - `examples`：1–2 组，`ja` / `zh` 不能为空；`ja` ≤ 30 字，口语化（会被渲染成聊天界面）
   - `sources`：至少 1 条，`url` 必须是 http(s)
   - `sourceUrl`：http(s) URL，指向该词的主要来源页
   - `sources[]`：新词条至少 2 条，至少 1 条是词条级页面；`kind: "entry" | "index"` 标明

   旧数据缺少 `era` / `status` 时，`words.js` 仍会按 `first_seen` / `tags` 暂定推导，但
   `validate.mjs` 已要求全件显式写全；新增数据不要依赖 fallback。

3. 运行 `npm run validate`，或直接 `npm run build`（会自动先校验）。

4. 新增分类不在本版范围内：分类固定为 4 个，若要改动需同时更新 `src/lib/categories.js`。

数据更新后，首页、全部词条索引、分类页、年代页、五十音行页、2026 页、搜索索引和 sitemap 都会在构建时自动重建。

## 目录结构

```
scripts/validate.mjs         数据校验（prebuild；validate-words.mjs 为兼容 wrapper）
scripts/normalize.mjs        去重键规范化
scripts/merge.mjs            批次合并 + 冲突记录
scripts/report.mjs           词库统计
scripts/qa-check.mjs         结构 QA + 10% 抽样
scripts/scope-review.mjs     全库准入筛查（slang/work/person/general）
scripts/scope-review.json    准入判定结果（27 条 general 已删除）
scripts/select-candidates.mjs 从语料挑未收录候选
scripts/batches/             第三波 selection / overrides / 生成的 batch
src/data/words.json          词条数据（唯一数据源）
src/lib/site.js              SITE_URL / BASE_PATH / 链接与 canonical 助手
src/lib/categories.js        固定 4 分类定义与颜色
src/lib/eras.js              年代定义（1980s–2026）、排序与路径
src/lib/status.js            旬 / 定番 / 死語 定义与颜色
src/lib/kana.js              五十音行映射、假名归一与路径
src/lib/words.js             数据读取、年代/status/行推导、排序与相关词计算
src/layouts/BaseLayout.astro  HTML 骨架、meta、canonical、JSON-LD 插槽
src/components/              Header / Footer / Breadcrumbs / WordCard / SearchBox / JsonLd
src/pages/                   首页、词条页、分类页、2026、About、404、search-index、robots
src/styles/global.css        全站样式
public/favicon.svg           站点图标（内联 SVG，无外部请求）
```

## 说明

- 站点界面语言为中文（`<html lang="zh-CN">`），日文原文标 `lang="ja"`。
- 搜索为纯前端：构建时生成 `/search-index/manifest.json` 与各分片 JSON，页面按首字懒加载对应分片、必要时回退 `all.json`，支持日文、假名、罗马字和中文，不依赖第三方搜索服务。
- 首页只渲染精选与入口；全量词条在 `/words/` 按五十音行分组、每页 100 条分页，五十音行另有独立分页页，避免一次性渲染上千个卡片拖慢首屏。
- 全站不加载 CDN 字体、图标或统计脚本。
