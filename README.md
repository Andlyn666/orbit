# Orbit

Orbit 是一个网站工作室。一段提示词会变成一个小型静态网站：Mira 规划页面，Kai 编写 HTML，工作室在内容保存后立刻预览，发布后用公开链接提供其中一个版本。

没有账号。所有项目存在同一个数据库里，用 UUID 标识。

## 技术栈

- Next.js App Router、React、TypeScript
- 工作室界面使用 Tailwind CSS
- Drizzle ORM，底层是 Postgres
- 两个 Agent 调用兼容 OpenAI 的 chat completions 接口

生成出来的网站不是 Next.js 应用。每个站点是几份独立的 HTML 文档，以 JSON 存在数据库里。

## 请求流程

1. `POST /api/projects` 保存提示词并返回项目 id。最初的标题是提示词的前 60 个字符。
2. 构建器打开 `/studio/[projectId]`。项目状态仍是 `draft`、`planning` 或 `building` 时，客户端调用 `POST /api/projects/[projectId]/generate`。
3. 生成和修改都用 server-sent events 返回进度。某个 Agent 开始或结束时，客户端更新构建日志。Kai 每开始或写完一页，也会发出 `page` 事件，日志和预览会显示“正在写哪一页，第几页，共几页”。已经写入数据库的页面会立刻刷新预览。
4. 修改是 `POST /api/projects/[projectId]/revise`，请求体为 `{ "message": "..." }`。这一步只运行 Kai。
5. 发布会钉住当前版本。下载把该版本打成 `site.zip`。

项目状态依次是 `draft`、`planning`、`building` 或 `revising`，最后到 `ready`。第一次构建失败会变成 `error`。修改失败时，如果已有版本里还有 HTML，状态回到 `ready`。

## Agent 设计

两个 Agent。各自的工作一次只做一件事，页面则拆成多次模型调用，避免慢模型一次吐出整个网站。

| Agent | 职责 | 何时运行 |
| --- | --- | --- |
| Mira | 规划 | 第一次构建，且还没有保存过计划时，只调用一次 |
| Kai | 构建 | 第一次构建时每页一次；每次修改也是每页一次 |

Mira 返回 JSON：`title`、`audience`、`brief`，以及 1 到 5 个页面。第一页必须是 `index.html`。其余路径是小写 kebab-case，并以 `.html` 结尾。每个页面带一组简短的区块名称。计划使用与提示词相同的语言。Mira 不规划账号、结账、广告或统计。

Kai 返回 JSON，包含 `summary` 和 `files`。每个文件是一份完整 HTML：doctype、head、body，CSS 全部放在 head 里的一个 `<style>` 中。页面文案跟随计划的语言。页面之间用相对链接，例如 `about.html`。允许一小段内联脚本做菜单，或让表单在页面上显示已收到。不允许外部样式、字体、图片、`script src`、iframe、`fetch`、cookie，也不允许访问父窗口。

模型请求发到 `{LLM_BASE_URL}/chat/completions`，temperature 为 `0.4`。客户端先带上 `response_format: json_object`；如果服务商拒绝这个字段，就去掉它再请求一次。JSON 可以从原文、代码围栏，或最外层的 `{...}` 里解析出来。

Mira 的 token 上限是 2,000。Kai 每一页的上限是 5,000。单次 HTTP 请求 180 秒超时。生成和修改两条路由的 `maxDuration` 是 300 秒。

不同模型会附加不同参数：

- 模型 id 含 `glm-5.3` 时发送 `thinking.type: enabled` 和 `reasoning_effort: low`。这类模型必须开启思考，默认力度又很高。
- 其他以 `glm` 开头的模型发送 `thinking.type: disabled`。
- 其余模型不附加这些参数。

Kai 每写完一页，就把已完成的页面写进当前版本。重试时，已经有 HTML 的页面会跳过。修改不会原地改这个版本。Kai 按修改说明和当前 HTML 重写每一页，然后插入一行新版本。计划本身保持不变。

进程内存里有一个集合，用来阻止同一个项目在该进程上同时构建两次。客户端收到 `already_running` 后会等待，并轮询项目，直到状态变成 `ready` 或 `error`。

`assertPlan` 和 `assertFiles` 会在入库前拒绝形状不对的结果。HTML 随后会去掉外部脚本、样式表、iframe、object、embed、base 标签和 `javascript:` 链接。页面必须包含 `<html>` 标签，并且小于 200,000 个字符。

## 数据库持久化

表在进程启动时用 `CREATE TABLE IF NOT EXISTS` 创建。没有单独的迁移工具。

| 表 | 内容 |
| --- | --- |
| `projects` | id、标题、原始提示词、状态、发布 slug、已发布版本 id、时间戳 |
| `versions` | 一份快照的计划 JSON 和 HTML 文件 JSON |
| `messages` | 提示词、Mira 的简介、Kai 的摘要、修改说明、系统错误 |

`projects.id` 是 UUID 主键。`published_slug` 唯一。删除项目时，版本和消息会级联删除。工作室始终读取最新的一个版本。

数据库如何选择：

- 设置了 `DATABASE_URL`：使用最多 3 个连接的 `pg` 连接池，再交给 Drizzle 的 node-postgres 驱动。Neon 和 Vercel 走这条路径。在 Vercel 上如果没有 `DATABASE_URL`，应用会拒绝启动。
- 没有 `DATABASE_URL`：PGlite 把本地 Postgres 目录放在 `.data/pglite`；如果设置了 `ORBIT_DATA_DIR`，就用那个目录。这只用于本地开发。这些数据不会自动复制到 Neon。

连接以 `globalThis` 上的单例保存，Next.js 开发时热重载会复用它。`.env.local` 只在 Next.js 进程启动时读取。改完后需要重新运行 `npm run dev`。

## 即时展示

预览不是另一次构建。查看器是一个 iframe，指向已经存好的 HTML：

```text
/api/preview/{projectId}/{page}
```

这个路由读取最新版本并返回对应页面。Kai 每保存一页，客户端就重新读取项目。iframe 的 `src` 带上版本 id 和一个刷新计数；文件内容变化时计数也会增加，浏览器因此会加载新的 HTML。

公开站点由同一套渲染逻辑提供，地址是 `/p/{slug}/{page}`。只访问 `/p/{slug}` 时返回 `index.html`。没有扩展名的路径会补上 `.html`。含 `..` 或反斜杠的路径会被拒绝。

返回 HTML 之前，相对的 `href` 和 `src` 会改写到该路由的基址上。已发布页面里的 `about.html` 会变成 `/p/{slug}/about.html`。绝对地址、哈希，以及已经以 `/` 开头的值保持原样。

iframe 的 sandbox 只有 `allow-scripts`，生成页面因此不与工作室同源。响应还带严格的 Content-Security-Policy：默认不允许网络请求，只允许内联 CSS 和脚本，图片只能来自 `data:` 和 `blob:`，不允许表单提交，只允许被工作室页面嵌入。响应缓存策略是 `no-store`。

App Viewer 可以切换页面，在桌面宽度和 390px 的手机宽度之间切换，重新加载，或在新标签页打开同一个预览地址。

## 发布与下载

发布会把 `published_slug` 和 `published_version_id` 写到项目上。第一次发布用计划标题加上 4 个随机字符生成 slug。之后再次发布会保留这个 slug，并把它指向最新版本。slug 已被占用时会重新生成一个。

公开地址一直提供被钉住的那个版本。一次修改会产生更新的版本，但在再次点击发布之前，`/p/{slug}` 不会变。这时工作室会把线上链接标成已过期。

`GET /api/projects/[projectId]/download` 用 `fflate` 把当前版本的 HTML 打成 `site.zip`。压缩包里是库存的原文，不包含预览时的地址改写。

## 限制

生成和修改对每个客户端地址每 10 分钟最多 6 次模型调用。地址取 `x-forwarded-for`，否则记为 `local`。计数器和“正在构建”集合都在进程内存里，所以不会在多个 Vercel 实例之间共享，进程重启后也会清零。

提示词长度是 8 到 4,000 个字符。修改说明是 2 到 4,000 个字符。

## 服务端日志

构建器底部的文字只存在于当前浏览器会话。服务器另有一行一条的 JSON 日志，写到进程的标准输出。本地看运行 `npm run dev` 的终端，部署后看 Vercel 的运行日志。

日志记录项目创建、数据库驱动、Mira 和 Kai 的开始与结束、每一页的路径和耗时、模型请求的状态和耗时、发布，以及失败原因。其中不包含提示词原文、HTML、连接串或 API key。

## 配置

把 `.env.example` 复制为 `.env.local`。

| 变量 | 作用 |
| --- | --- |
| `DATABASE_URL` | Postgres 连接串。Vercel 上必填。本地留空则使用 PGlite。 |
| `LLM_BASE_URL` | 兼容 OpenAI 的接口地址，末尾不要斜杠；如果地址本身已经以 `/chat/completions` 结尾则保留。 |
| `LLM_API_KEY` | 该接口的 Bearer token。 |
| `LLM_MODEL` | 模型 id。GLM 5.3 会使用上面的思考参数。 |
| `NEXT_PUBLIC_APP_URL` | 发布链接使用的公开源站，末尾不要斜杠。 |
| `ORBIT_DATA_DIR` | 未设置 `DATABASE_URL` 时可选的 PGlite 目录。 |

不要提交 `.env.local`。

## 本地开发

```bash
npm install
npm run dev
```

工作室地址是 `http://localhost:3000`。`npm run verify` 用替身模型输出，在本地数据库上跑通规划、构建、修改、发布和打包。`npm run build` 生成生产构建。

## 部署

`vercel.json` 把框架设为 Next.js，构建命令和输出目录保持 Next.js 的默认值。不要把 Vercel 配成寻找 `public` 目录的静态站点。

在 Vercel 项目里设置 `DATABASE_URL`、`LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL` 和 `NEXT_PUBLIC_APP_URL`。`NEXT_PUBLIC_APP_URL` 是部署后的源站，例如 `https://your-project.vercel.app`。
