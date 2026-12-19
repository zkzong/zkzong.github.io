# Zong's Blog

基于 [Hexo 8](https://hexo.io/) + [Fluid](https://hexo.fluid-dev.com/) 的个人技术博客源码。

- 线上地址：<https://zkzong.github.io/>
- 源码分支：`hexo`
- 部署分支：`master`（GitHub Pages 静态站点）

## 技术栈与目录结构

| 组件 | 版本 / 说明 |
| --- | --- |
| Hexo | 8.1.2（内置 Nunjucks 模板渲染） |
| 主题 | [Fluid](https://github.com/fluid-dev/hexo-theme-fluid) 1.9.9（npm 安装，位于 `node_modules/hexo-theme-fluid`） |
| 搜索 | Fluid 内置本地搜索，生成 `local-search.xml` |
| 评论 | Gitalk（issue 映射与 NexT 时期保持一致） |
| 统计 | Busuanzi 访问计数 |
| 部署 | `hexo-deployer-git` 推送到 `master` 分支 |

```text
.
├── _config.yml            # Hexo 站点配置（标题、链接、部署等）
├── _config.fluid.yml      # Fluid 主题定制配置（菜单、Gitalk、搜索、Busuanzi 等）
├── _config.next.yml       # 旧 NexT 配置（已停用，仅保留用于回退）
├── package.json           # 依赖与 npm 脚本
├── scripts/
│   └── auto-excerpt.js    # 自动生成首页 150 字摘要
├── source/
│   ├── _posts/            # 文章，按技术分类放在子目录中
│   └── about/             # 关于页（需 `layout: about`）
└── themes/                # 旧主题目录（Fluid 通过 npm 安装，不使用此目录）
```

说明：

- 分类页 `/categories/`、标签页 `/tags/` 和 404 页面由 Fluid 自动生成，无需在 `source/` 下创建对应页面。
- 关于页 `source/about/index.md` 的 Front Matter 需要包含 `layout: about`，内容展示由 `_config.fluid.yml` 中的 `about` 配置控制。
- 主题自带的图标、默认头图等静态资源位于 `node_modules/hexo-theme-fluid/source/img/`；如需替换为个人头像或背景图，可放到 `source/img/` 并在 `_config.fluid.yml` 中修改路径。

生成产物（不纳入 Git）：`public/`、`db.json`、`.deploy_git/`、`node_modules/`。

## 环境准备

- Node.js 20+（当前使用 Node 24）
- npm 10+

首次拉取代码后安装依赖：

```bash
npm install
```

## 新增文章

### 1. 创建文章

在根目录执行：

```bash
# 直接放在 source/_posts/ 下
npx hexo new post "文章标题"

# 放到分类子目录（推荐，与现有文章结构一致）
npx hexo new post "Java/文章标题"
```

由于 `_config.yml` 开启了 `post_asset_folder: true`，创建文章时会同时生成同名资源文件夹，例如：

```text
source/_posts/Redis/
├── Redis哨兵模式安装与配置.md
└── Redis哨兵模式安装与配置/
    └── Redis主从复制模式.png
```

### 2. 编辑 Front Matter

文章顶部需包含（至少 `title` 和 `date`）：

```yaml
---
title: Redis哨兵模式安装与配置
date: 2019-04-19
categories: Redis
tags:
  - Redis
  - 哨兵
---
```

正文使用 Markdown 编写。

### 3. 引用图片

图片放入同名资源文件夹后，在文章中使用相对路径引用（与现有 Redis 文章一致）：

```markdown
![Redis主从复制模式](Redis哨兵模式安装与配置/Redis主从复制模式.png)
```

也可以通过 `hexo-asset-link` 使用资源路径标签，但推荐保持上面这种写法。

### 4. 首页摘要

`scripts/auto-excerpt.js` 会为没有 `<!-- more -->` 标记的文章自动生成 150 字纯文本摘要。

如需自定义摘要位置，在正文中插入：

```markdown
<!-- more -->
```

### 5. 提交前检查

```bash
npm run clean
npm run build
npm run server
```

确认首页摘要、文章图片、评论区和搜索均正常后再提交。

## 本地运行与构建

| 命令 | 说明 |
| --- | --- |
| `npm run clean` | 清理 `public/` 与 `db.json` 缓存 |
| `npm run build` | 生成静态站点到 `public/` |
| `npm run server` | 启动本地预览服务（默认 `http://localhost:4000`） |
| `npx hexo server -p 4000` | 指定端口启动本地服务 |
| `npm run deploy` | 推送静态站点到远程 `master` 分支 |

本地预览：

```bash
npm run server
# 浏览器打开 http://localhost:4000/
```

支持热重载，修改文章或 `_config*.yml` 后刷新即可；若修改了 `_config.yml`，建议重启一次本地服务。

## 远程部署

`_config.yml` 中已配置：

```yaml
deploy:
  type: git
  repository: https://github.com/zkzong/zkzong.github.io.git
  branch: master
```

部署步骤：

```bash
# 1. 确认当前在 hexo 分支且工作区干净
git status
git branch --show-current

# 2. 本地构建并检查
npm run clean
npm run build
npm run server

# 3. 提交源码并推送到 hexo 分支
git add -A
git commit -m "更新文章"
git push origin hexo

# 4. 部署静态站点到 master 分支（GitHub Pages 源）
npm run deploy
```

说明：

- `npm run deploy` 实际执行 `hexo deploy`，通过 `hexo-deployer-git` 将 `public/` 提交到远程 `master`，由 GitHub Pages 提供访问。
- 部署时会对 `master` 分支进行强制更新，**不要手动在 `master` 分支上开发或提交源码**。
- 部署完成后 Pages 生效通常需要几十秒到几分钟，并可能受 CDN 缓存影响；可用带时间戳的 URL 验证最新内容。
- 如果访问 `github.com` 超时或连接重置，重试或配置代理后再次执行 `git push` 和 `npm run deploy`。

## 分支管理

仓库有两个核心分支（及 GitHub 上的 dependabot 自动更新分支）：

| 分支 | 用途 | 是否手改 |
| --- | --- | --- |
| `hexo` | 博客源码（配置、Markdown、主题、脚本） | 是，日常开发分支 |
| `master` | `hexo deploy` 生成的静态站点，GitHub Pages 发布源 | 否，由部署命令自动更新 |
| `dependabot/*` | GitHub 自动依赖升级分支 | 按需合并或忽略 |

常用命令：

```bash
# 查看分支
git branch -a

# 切换/拉取源码分支
git switch hexo
git pull origin hexo

# 创建临时功能分支（可选）
git switch -c feature/new-post
# 完成后合并回 hexo
git switch hexo
git merge feature/new-post

# 推送源码
git push origin hexo
```

注意事项：

- `.gitignore` 已忽略 `node_modules/`、`public/`、`db.json`、`npm-debug.log`、`.deploy_git/`、`.idea/`，不要把它们重新加入版本控制。
- 主题定制放在根目录 `_config.fluid.yml`，升级 `hexo-theme-fluid` 时不会丢失配置；完整默认配置见 `node_modules/hexo-theme-fluid/_config.yml`。
- 依赖安装时如遇 peer dependency 冲突，可使用 `npm install --legacy-peer-deps`。
- `_config.yml` 需使用 UTF-8（无 BOM）编码编辑；在 PowerShell 5 中避免用 `Get-Content` 默认编码读取后再 `Set-Content -Encoding utf8` 写回，否则中文会乱码。
- 若合并了新的依赖或修改了 `package.json`，记得同步提交 `package-lock.json`。
