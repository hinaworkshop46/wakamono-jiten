# SEO P1B 修复报告（年代入口 / JSON-LD / 首页榜单与移动端锚点）

基线：`origin/main` = `072fab3`（`git fetch origin main` 后无新提交，工作分支基于该提交）。
构建：`ASTRO_TELEMETRY_DISABLED=1 npm run build` 成功，**3,333 页**。

## 53 · 年代入口补齐 2026

- `/era/` 时间轴改为读取 `src/lib/eras.js` 全量 `ERAS`，出现 **6** 个年代入口（含 `2026`）。
- 计数：1980s 360 + 1990s 297 + 2000s 752 + 2010s 1,089 + 2020s 491 + 2026 114 = **3,103**，等于全站唯一词条数。
- 口径：2026 单独成组，**不与 2020s 重叠**；2020s 只统计 2020–2025 年。`/era/` 已加一句说明。
- `FilterIndex` 删除 `include2026` 分支，所有列表页统一展示 **6** 个年代选项；`/era/2026/` 自己也显示 6 组。
- `FilterIndex` 底部增加可抓取入口「按年代浏览全部年代 →」，链接 `/era/`，`/words/` 与全部列表页均可抓取。

| 页面 | 年代选项数 | 含 2026 |
| --- | --- | --- |
| `/c/sns/` | 6 | 是 |
| `/era/2020s/` | 6 | 是 |
| `/words/` | 6 | 是 |
| `/tag/SNS/` | 6 | 是 |
| `/era/2026/` | 6 | 是 |

## 54 · JSON-LD 结构修正

词条页 JSON-LD：

- `WebPage`：`@id: <canonical>#page`、`url`、`inLanguage: ["zh-CN","ja"]`、`citation`（只输出词条级具体来源 URL，索引页不输出；没有具体来源时省略）、`mainEntity`。
- `mainEntity`：`DefinedTerm`，含 `name` / `alternateName`（假名、罗马字）/ `description`（与页面唯一的中文主定义一致）/ `inDefinedTermSet`。
- `DefinedTerm` 不再直接带 `citation` / `inLanguage`。
- 词条页移除顶部重复的短定义段落，正文只保留「什么意思」卡片中的一份主定义。

校验结果：

- 全站 **3,334** 个 HTML 文件、**6,436** 个 JSON-LD 块全部 `JSON.parse` 成功，失败 **0**。
- **3,103** 个词条页全部满足上述结构；`DefinedTerm` 带 `citation`/`inLanguage` 的页面 **0**。
- 手工抽 16 页（首页、7 个词条页、/era/、/era/2026/、/era/2020s/、分类、标签、五十音、/hot/、/words/、About）全部可解析。
- sitemap 前 50 个 URL 对应页面全部可解析且都有 JSON-LD。

## 55 · 首页榜单入口与移动端

- 首页「常用热词 →」改为 `/hot/#popular`；「最新热词 →」保持 `/hot/`。
- `/hot/` 实测：`#latest` 选中 latest tab，`#popular` 选中 popular tab；禁用 JS 时两个面板均可见，各 20 条。
- 列表页 ≤480px 增加原生锚点「跳到词条列表」`href="#word-list"`；点击后 hash 变为 `#word-list`，列表顶部定位到粘性头下方 86px。
- 移动端压缩顶部留白后，`/words/` 首张词卡顶部从基线 **735px** 降到 **642px**（375px 与 390px 实测相同）。
- 未隐藏任何筛选：列表页仍保留 5 个筛选组、43 个筛选项；未改词卡信息密度。

## 复现

```sh
ASTRO_TELEMETRY_DISABLED=1 npm run build
# JSON-LD 校验：遍历 dist 下全部 .html，提取 <script type="application/ld+json"> 并 JSON.parse
# 年代筛选校验：抽取列表页 HTML，统计「年代」details 内 class="filter-option" 的 /era/*/ 链接数
```
