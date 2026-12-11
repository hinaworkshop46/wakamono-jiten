# 日本流行語ミニ辞典 / 日本流行语小辞典

为中文读者编写的日本流行语辞典。每个词都有日文原词、读音、中文意思、中文网络语对照、真实语感和出处。

Astro 5 静态站，无 React/Vue/Svelte 集成，无 CSS 框架，零外部请求。

## 技术栈

- Node.js 24 + npm
- Astro 5（`output: "static"`）
- `@astrojs/sitemap` 生成 sitemap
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

构建前会自动运行 `scripts/validate-words.mjs`（即 `prebuild`），校验 `src/data/words.json`；不通过则构建失败并指出具体词条与字段。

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
| `/words/` | 全部词条入口：按五十音行分组，显示词条数与代表词；顶部有搜索 |
| `/words/<slug>/` | 词条页（读音、中文意思、网络语对照、语感、例文、出处、相关词） |
| `/kana/<row>/` | 五十音行页：`a` / `ka` / `sa` / `ta` / `na` / `ha` / `ma` / `ya` / `ra` / `wa` / `other` |
| `/era/<era>/` | 年代页：`1990s` / `2000s` / `2010s` / `2020s` / `2026` |
| `/c/<category>/` | 分类页，固定 4 个：`emotion` / `aizuchi` / `sns` / `relation` |
| `/2026/` | 初出年代为 2026 的词条集合与「モデルプレス流行語大賞2026」出处说明 |
| `/about/` | 关于本站、编辑方针、数据说明 |
| `/search-index.json` | 构建时生成的搜索索引 |
| `/robots.txt` | 允许全部抓取，指向 sitemap |

## 如何扩充词条

1. 在 `src/data/words.json` 追加一个对象，字段如下：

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
     "tags": ["2026", "SNS"]
   }
   ```

2. 字段规则（由 `scripts/validate-words.mjs` 强制）：

   - `slug`：唯一，只含 `[a-z0-9-]`，决定词条 URL
   - 必填字符串：`word` / `kana` / `romaji` / `pos` / `meaning_zh` / `meaning_ja` / `zh_equivalent` / `nuance` / `first_seen`
   - `categories`：至少 1 个，只能取 `emotion`、`aizuchi`、`sns`、`relation`（也接受对应的中文表记）
   - `era`：`1990s` / `2000s` / `2010s` / `2020s` / `2026` 之一，决定年代页与首页「最新收录」排序
   - `status`：`旬` / `定番` / `死語` 之一，显示在词条页与卡片徽标上
   - `examples`：至少 1 组，`ja` 与 `zh` 都不能为空
   - `sources`：至少 1 条，`url` 必须是 http(s)
   - `related`：数组，其中的 slug 必须存在，且不能是自己
   - `tags`：自由字符串数组，仅作展示；`/2026/` 与年代页由 `era` 决定，不再看 `tags`

   旧数据缺少 `era` / `status` 时，构建会按 `first_seen` 与 `tags` 暂定推导并给出警告；正式数据应显式写全。

3. 运行 `npm run validate`，或直接 `npm run build`（会自动先校验）。

4. 新增分类不在本版范围内：分类固定为 4 个，若要改动需同时更新 `src/lib/categories.js`。

数据更新后，首页、全部词条索引、分类页、年代页、五十音行页、2026 页、搜索索引和 sitemap 都会在构建时自动重建。

## 目录结构

```
scripts/validate-words.mjs   数据校验（prebuild）
src/data/words.json          词条数据（唯一数据源）
src/lib/site.js              SITE_URL / BASE_PATH / 链接与 canonical 助手
src/lib/categories.js        固定 4 分类定义与颜色
src/lib/eras.js              年代定义（1990s–2026）、排序与路径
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
- 搜索为纯前端：构建时生成 `/search-index.json`，首页 fetch 后在本地过滤，支持日文、假名、罗马字和中文，不依赖第三方搜索服务。
- 首页只渲染精选与入口；全量词条按五十音行拆到 `/kana/<row>/`，`/words/` 只放行入口卡，避免一次性渲染上千个卡片拖慢首屏。
- 全站不加载 CDN 字体、图标或统计脚本。
