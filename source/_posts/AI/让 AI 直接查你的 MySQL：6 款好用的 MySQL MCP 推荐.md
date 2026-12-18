---
title: 让 AI 直接查你的 MySQL：6 款好用的 MySQL MCP 推荐
date: 2026-12-18
categories: AI
---

> 本文整理自 2026 年 12 月的最新的社区数据，包含选型建议、配置示例和安全避坑指南，建议收藏备用。

## 为什么要用 MySQL MCP？

以前让 AI 帮忙查数据，流程是这样的：你描述表结构 → 它写 SQL → 你复制到客户端执行 → 报错了再贴回来……来回折腾。

有了 **MySQL MCP（Model Context Protocol）**，AI 客户端（Claude Code、Cursor、Cline、Windsurf 等）可以直接连接数据库，自动看表结构、跑查询、分析慢 SQL，真正实现"用自然语言查库"。

但问题也来了：市面上 MySQL MCP 少说几十个，到底选哪个？哪些默认只读？哪些适合生产环境？

我把主流方案都研究了一遍，下面的结论可以直接抄作业。

## 先看一眼总览

| 项目 | 语言 | Star | 只读默认 | 适合谁 |
|---|---|---|---|---|
| [**bytebase/dbhub**](https://github.com/bytebase/dbhub) | TypeScript | ~4k | 配置开启 | 通用首选，多数据库 |
| [**benborla/mcp-server-mysql**](https://github.com/benborla/mcp-server-mysql) | JS/Node | ~2.2k | ✅ 默认只读 | MySQL 专用，稳妥 |
| [**designcomputer/mysql_mcp_server**](https://github.com/designcomputer/mysql_mcp_server) | Python | ~1.4k | ❌ 无只读模式 | 快速探索陌生库 |
| [**call518/MCP-MySQL-Ops**](https://github.com/call518/mcp-mysql-ops) | Python | 中 | ✅ 只读 | DBA 运维诊断 |
| [**askdba/mysql-mcp-server**](https://github.com/askdba/mysql-mcp-server) | Go | 新秀 | ✅ 完全只读 | 轻量、审计日志 |
| 厂商托管（[AWS](https://github.com/awslabs/mcp) / [Google](https://github.com/googleapis/mcp-toolbox) / [MariaDB](https://github.com/MariaDB/mcp) / [PlanetScale](https://planetscale.com/docs/connect/mcp)） | - | - | 视产品而定 | 云上或特定生态 |

> 数据参考：GitHub、Glama、Bytebase 等公开榜单，Star 数会随时间变化，仅作参考。

## 1. DBHub：通用首选

仓库：[github.com/bytebase/dbhub](https://github.com/bytebase/dbhub)（MIT 协议）

DBHub 是 [Bytebase](https://www.bytebase.com/) 出品的数据库 MCP 网关，一个服务同时支持 **MySQL、MariaDB、PostgreSQL、SQL Server、Oracle、ClickHouse、SQLite**。

亮点：

- **极简**：默认只暴露 `execute_sql` 和 `search_objects` 两个工具，上下文占用小
- **安全护栏**：支持只读模式、行数限制、查询超时、SSH 隧道
- **多连接**：一个进程同时连生产库和测试库，按数据源分别配置权限
- **活跃**：近期更新频繁，社区响应快

**一行命令体验：**

```bash
npx -y @bytebase/dbhub --transport stdio \
  --dsn "mysql://user:pass@host:3306/dbname"
```

**进阶玩法**：用 TOML 配置文件，生产库只读、本地库可写，互不影响（DBHub 2.x 起，`readonly`、`max_rows` 改为按工具配置）。

```toml
# dbhub.toml（DBHub 2.x）
[[sources]]
id = "prod"
dsn = "mysql://readonly_user:pass@prod-host:3306/app"
query_timeout = 30

[[sources]]
id = "local"
dsn = "mysql://root:pass@localhost:3306/dev"

# 只读和行数限制按工具配置
[[tools]]
name = "execute_sql"
source = "prod"
readonly = true
max_rows = 200

[[tools]]
name = "search_objects"
source = "prod"

[[tools]]
name = "execute_sql"
source = "local"
readonly = false

[[tools]]
name = "search_objects"
source = "local"
```

启动时加上 `--config dbhub.toml` 即可。注意：某个数据源一旦配置了 `[[tools]]`，默认工具就不会自动开启，需要像上面一样把 `search_objects` 也显式列出来。

**适合**：绝大多数人，尤其是同时用多种数据库、或者想给生产库加一道保险的团队。

## 2. benborla/mcp-server-mysql：MySQL 专用，默认最保守

仓库：[github.com/benborla/mcp-server-mysql](https://github.com/benborla/mcp-server-mysql)（MIT 协议）
npm：[npmjs.com/package/@benborla29/mcp-server-mysql](https://www.npmjs.com/package/@benborla29/mcp-server-mysql)

如果只需要连 MySQL，不想引入多数据库的复杂度，这个是最经典的选择。

亮点：

- **默认只读**：INSERT / UPDATE / DELETE 全部禁用，必须通过环境变量逐项开启
- **按 schema 授权**：可以让 production 只读、staging 可写
- **支持 SSL、SSH 隧道、多库模式**

**Claude Desktop / Cursor 配置：**

```json
{
  "mcpServers": {
    "mysql": {
      "command": "npx",
      "args": ["-y", "@benborla29/mcp-server-mysql"],
      "env": {
        "MYSQL_HOST": "127.0.0.1",
        "MYSQL_PORT": "3306",
        "MYSQL_USER": "readonly_user",
        "MYSQL_PASS": "your_password",
        "MYSQL_DB": "your_db",
        "ALLOW_INSERT_OPERATION": "false",
        "ALLOW_UPDATE_OPERATION": "false",
        "ALLOW_DELETE_OPERATION": "false"
      }
    }
  }
}
```

注意：这个项目最近几个月更新节奏放缓，但功能稳定、用户量大，日常使用没问题。

**适合**：单实例 MySQL、重视默认只读安全的个人和中小团队。

## 3. designcomputer/mysql_mcp_server：Python 党的探索利器

仓库：[github.com/designcomputer/mysql_mcp_server](https://github.com/designcomputer/mysql_mcp_server)（MIT 协议）
PyPI：[pypi.org/project/mysql-mcp-server](https://pypi.org/project/mysql-mcp-server/)

Python 实现，安装只需一条命令：

```bash
uvx --from mysql-mcp-server mysql_mcp_server
```

亮点：

- 提供 `execute_sql`、`get_schema_info` 等工具，还有 `explore_database`、`analyze_table` 两个提示模板，引导 AI 系统性地了解陌生库
- 支持表名白名单校验，防注入
- 支持 SSE/HTTP 远程部署和 SSH 隧道

**注意**：它没有只读模式，DML 语句只靠"破坏性提示"提醒客户端确认。**务必使用只有 SELECT 权限的账号**，不要给 root。

```json
{
  "mcpServers": {
    "mysql": {
      "command": "uvx",
      "args": ["--from", "mysql-mcp-server", "mysql_mcp_server"],
      "env": {
        "MYSQL_HOST": "127.0.0.1",
        "MYSQL_PORT": "3306",
        "MYSQL_USER": "readonly_user",
        "MYSQL_PASS": "your_password",
        "MYSQL_DB": "your_db"
      }
    }
  }
}
```

**适合**：Python 技术栈、想快速摸清一个陌生数据库结构的开发者。

## 4. 运维诊断类：DBA 的好帮手

如果你想让 AI 帮你看慢查询、连接数、锁等待、表空间，可以考虑这两款：

- **[call518/MCP-MySQL-Ops](https://github.com/call518/mcp-mysql-ops)**：内置 19+ 个运维工具，覆盖服务器状态、连接、表大小、索引、锁、Performance Schema，兼容 MySQL 5.7.9+ / 8.0+ 和 RDS/Aurora，只读且生产安全
- **[askdba/mysql-mcp-server](https://github.com/askdba/mysql-mcp-server)**：Go 编写的单二进制，完全只读（拦截非 SELECT/SHOW/DESCRIBE/EXPLAIN），支持多 DSN 切换、查询超时、结构化审计日志，甚至自带 MySQL 9.0+ 的向量检索工具

**适合**：DBA、SRE，想用自然语言快速定位数据库性能问题。

## 5. 云厂商和生态方案

如果你的数据库跑在这些平台上，优先用"官方队"：

- **[Google MCP Toolbox for Databases](https://github.com/googleapis/mcp-toolbox)**：Go 编写，一个二进制支持多种数据库，社区 17k+ Star（在 Google 主仓库中），适合 GCP 和多云环境
- **[AWS Labs MySQL MCP](https://github.com/awslabs/mcp)**：面向 Aurora MySQL、RDS for MySQL，默认只读，加 `--allow_write_query` 才允许写
- **[MariaDB 官方 MCP](https://github.com/MariaDB/mcp)**：MariaDB 用户首选，默认只读（`MCP_READ_ONLY=true`）
- **[PlanetScale MCP](https://planetscale.com/docs/connect/mcp)**（[开源工具代码](https://github.com/planetscale/mcp-server)）：托管服务，OAuth 登录时选择只读或完整权限，还有"禁止无 WHERE 写操作"的护栏
- **[Oracle MySQL MCP](https://github.com/oracle/mcp/tree/main/src/mysql-mcp-server)**：面向 HeatWave，官方标注为概念验证，不建议直接上生产

> 小提示：以上链接大多指向 GitHub 仓库，安装前建议顺手点开 README 核对最新版本和配置项。

## 安全红线：配置之前一定要看

MCP 把数据库交给 AI，权限给多了就是事故。记住这 5 条：

**1. 绝不用 root，单独建只读账号**

```sql
CREATE USER 'mcp_readonly'@'127.0.0.1' IDENTIFIED BY '强密码';
GRANT SELECT ON your_db.* TO 'mcp_readonly'@'127.0.0.1';
FLUSH PRIVILEGES;
```

**2. 只读开关按配置走，不按调用者分**

同一个 MCP 进程里，所有客户端共享同一套权限。生产只读、测试可写，就起两个进程或配置两个 source。

**3. 限制爆炸半径**

开启 `max_rows`、`query_timeout`，只监听 `127.0.0.1`；远程访问走 SSH 隧道或 TLS。

**4. 写权限按需逐项开启**

真要让 AI 写数据，只对 dev/test 库开，并且只开必要的操作。

**5. 别把密码写进提交到 Git 的配置**

用环境变量或本地私有的配置文件，`.gitignore` 加上它。

## 到底怎么选？

最后给个懒人版结论：

- **只想快点用起来、还想要安全默认** → [**DBHub**](https://github.com/bytebase/dbhub)，配只读 source
- **只用 MySQL、不想碰多数据库** → [**benborla/mcp-server-mysql**](https://github.com/benborla/mcp-server-mysql)
- **Python 项目、探索未知库** → [**designcomputer/mysql_mcp_server**](https://github.com/designcomputer/mysql_mcp_server)（配只读账号）
- **DBA 排查性能问题** → [**call518/MCP-MySQL-Ops**](https://github.com/call518/mcp-mysql-ops) 或 [**askdba/mysql-mcp-server**](https://github.com/askdba/mysql-mcp-server)
- **用云数据库或特定生态** → 对应厂商官方 MCP

一句话总结：**工具选默认只读的，账号建只有 SELECT 的，生产环境永远留一道数据库层的门。**

## 附：项目链接汇总

- DBHub：https://github.com/bytebase/dbhub
- benborla/mcp-server-mysql：https://github.com/benborla/mcp-server-mysql
- designcomputer/mysql_mcp_server：https://github.com/designcomputer/mysql_mcp_server
- call518/MCP-MySQL-Ops：https://github.com/call518/mcp-mysql-ops
- askdba/mysql-mcp-server：https://github.com/askdba/mysql-mcp-server
- Google MCP Toolbox：https://github.com/googleapis/mcp-toolbox
- AWS Labs MCP：https://github.com/awslabs/mcp
- MariaDB MCP：https://github.com/MariaDB/mcp
- PlanetScale MCP：https://planetscale.com/docs/connect/mcp
- Oracle MySQL MCP：https://github.com/oracle/mcp/tree/main/src/mysql-mcp-server
