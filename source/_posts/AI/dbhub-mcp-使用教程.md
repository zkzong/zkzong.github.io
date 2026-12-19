---
title: DBHub MCP 使用教程
date: 2026-12-19
categories: AI
---

# DBHub MCP 使用教程

> DBHub（[github.com/bytebase/dbhub](https://github.com/bytebase/dbhub)）是 Bytebase 开源的一个**通用数据库 MCP 服务器**，一个进程即可连接 PostgreSQL、MySQL、MariaDB、SQL Server、Oracle、ClickHouse、SQLite 等多种数据库，让 Claude Code、Claude Desktop、Cursor、VS Code、Codex 等 AI 客户端用自然语言查询和操作数据库。
>
> 官网文档：<https://dbhub.ai>

---

## 1. 为什么用 DBHub

| 特性 | 说明 |
| --- | --- |
| **极简 / 省 token** | 默认只有 2 个工具（`execute_sql` + `search_objects`），工具定义合计仅约 261 token，最大限度节省上下文窗口 |
| **多数据库** | 一份配置同时接入 7 种数据库，替代"每个数据库一个 MCP server"的碎片化方案 |
| **多连接** | 通过 TOML 配置可同时挂载多个数据源（本地 / 开发 / 生产） |
| **护栏（Guardrails）** | 只读模式、行数上限（`max_rows`）、查询超时，防止 AI 跑飞 |
| **安全访问** | 支持 SSH 隧道（含多跳 ProxyJump）、SSL/TLS、AWS RDS IAM 认证 |
| **零依赖** | 基于 Node.js ≥ 22.5.0，`npx` 一行命令即可运行 |
| **附带 Web 工作台** | 内置 Workbench 网页界面，可直接执行 SQL、查看请求追踪 |

架构示意：

```
  Claude Desktop / Claude Code / Cursor / VS Code / Codex
                        │  (MCP 协议)
                        ▼
                     DBHub  ──────────▶ PostgreSQL
                        │            ─▶ MySQL / MariaDB
                        │            ─▶ SQL Server / Oracle
                        │            ─▶ ClickHouse / SQLite
                        └─ Workbench (Web UI)
```

---

## 2. 环境准备

- **Node.js ≥ 22.5.0**（DBHub 使用内置 `node:sqlite` 模块，版本过低无法运行）

```bash
node -v   # 需要 v22.5.0 以上
```

可选：

- Docker（如果你不想装 Node）
- 一个可连接的数据库；没有数据库时可以用内置演示库体验

验证安装（演示模式，自带一个员工示例数据库，无需配置）：

```bash
npx -y @bytebase/dbhub@latest --demo
```

---

## 3. 快速开始：连接一个数据库

### 3.1 命令行直连（单数据库）

用 `--dsn` 传入连接串即可：

```bash
npx -y @bytebase/dbhub@latest \
  --transport stdio \
  --dsn "postgres://user:password@localhost:5432/dbname?sslmode=disable"
```

各数据库 DSN 格式速查：

| 数据库 | DSN 格式 | 默认端口 |
| --- | --- | --- |
| PostgreSQL | `postgres://user:pass@host:5432/database?sslmode=require` | 5432 |
| MySQL | `mysql://user:pass@host:3306/database` | 3306 |
| MariaDB | `mariadb://user:pass@host:3306/database` | 3306 |
| SQL Server | `sqlserver://user:pass@host:1433/database` | 1433 |
| Oracle | `oracle://user:pass@host:1521/service_name`（或 `?sid=ORCL`） | 1521 |
| ClickHouse | `clickhouse://user:pass@host:8123/database`（HTTP 接口） | 8123 |
| SQLite | `sqlite:///abs/path/file.db`、`sqlite:///./rel.db`、`sqlite:///:memory:` | - |

> 提示：如果密码里含有 `@`、`:`、`/` 等特殊字符，建议改用 TOML 的分项参数写法（见第 4 节）。

### 3.2 传输方式

- `--transport stdio`：默认，本地进程通信，绝大多数 MCP 客户端用这个
- `--transport http --port 8080`：启动 HTTP 服务，可配合 Workbench 或远程接入

```bash
npx -y @bytebase/dbhub@latest --transport http --port 8080 \
  --dsn "postgres://user:password@localhost:5432/dbname?sslmode=disable"
```

---

## 4. 多数据源配置（dbhub.toml）

单个数据库用 `--dsn` 就够了；需要**同时连多个库**时，写一个 `dbhub.toml` 并用 `--config` 指定（注意：只有传了 `--config` 才会加载该文件）。

### 4.1 示例

```toml
# dbhub.toml

# 本地开发 PostgreSQL
[[sources]]
id = "local_pg"
description = "本地开发库"
dsn = "postgres://postgres:postgres@localhost:5432/myapp"

# 密码含特殊字符时，用分项参数写法
# [[sources]]
# id = "local_pg"
# type = "postgres"
# host = "localhost"
# port = 5432
# database = "myapp"
# user = "postgres"
# password = "p@ss:word/123"
# sslmode = "disable"

# 生产库（走 SSH 堡垒机 + 懒连接）
[[sources]]
id = "prod_pg"
dsn = "postgres://app_user:secure_password@10.0.1.100:5432/myapp_prod?sslmode=require"
lazy = true                 # 首次查询时才建立连接，避免启动开销
connection_timeout = 30
ssh_host = "bastion.company.com"
ssh_port = 22
ssh_user = "deploy"
ssh_key = "~/.ssh/id_ed25519"

# MySQL
[[sources]]
id = "local_mysql"
dsn = "mysql://root:mysql@localhost:3306/myapp"

# SQLite
[[sources]]
id = "project_sqlite"
dsn = "sqlite:///./data/database.db"
```

运行：

```bash
npx -y @bytebase/dbhub@latest --config ./dbhub.toml
```

### 4.2 常用 source 字段

| 字段 | 说明 |
| --- | --- |
| `id` | 必填，数据源唯一标识 |
| `description` | 可选，给 AI 看的描述，帮助它选对库 |
| `dsn` | 连接串 |
| `lazy` | `true` 时延迟到第一次查询才连接 |
| `search_path` | 仅 PostgreSQL，逗号分隔的 schema 列表 |
| `timezone` / `charset` / `collation` | MySQL/MariaDB 专属 |
| `ssh_host` / `ssh_user` / `ssh_key` … | SSH 隧道；`ssh_proxy_jump` 支持多跳 |
| `aws_iam_auth` / `aws_region` | AWS RDS IAM 认证（免密） |

完整字段与更多示例见官方配置文件：[`dbhub.toml.example`](https://github.com/bytebase/dbhub/blob/main/dbhub.toml.example)。

---

## 5. 接入 MCP 客户端

### 5.1 Claude Code

方式一：官方插件（推荐）

```
/plugin marketplace add bytebase/dbhub
/plugin install dbhub@dbhub
```

方式二：手动添加

```bash
claude mcp add dbhub -- npx -y @bytebase/dbhub@latest --dsn "postgres://user:pass@localhost:5432/mydb"
```

### 5.2 Claude Desktop

编辑配置文件（Windows：`%APPDATA%\Claude\claude_desktop_config.json`，macOS：`~/Library/Application Support/Claude/claude_desktop_config.json`）：

```json
{
  "mcpServers": {
    "dbhub": {
      "command": "npx",
      "args": [
        "-y", "@bytebase/dbhub@latest",
        "--config", "C:/path/to/dbhub.toml"
      ]
    }
  }
}
```

> 也可以用单库写法：`"args": ["-y", "@bytebase/dbhub@latest", "--dsn", "postgresql://localhost/mydb"]`

保存后**重启 Claude Desktop**，左下角工具图标里应出现 `dbhub`。

### 5.3 Cursor

编辑 `~/.cursor/mcp.json`（或项目内 `.cursor/mcp.json`）：

```json
{
  "mcpServers": {
    "dbhub": {
      "command": "npx",
      "args": ["-y", "@bytebase/dbhub@latest", "--config", "./dbhub.toml"]
    }
  }
}
```

然后在 Cursor 设置 → MCP 中确认已启用。

### 5.4 VS Code（Copilot）

项目根目录 `.vscode/mcp.json`：

```json
{
  "servers": {
    "dbhub": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@bytebase/dbhub@latest", "--dsn", "sqlite:///./demo.db"]
    }
  }
}
```

### 5.5 通用规则

所有客户端本质都是同一段配置：**command + args**。

```json
{
  "mcpServers": {
    "dbhub": {
      "command": "npx",
      "args": ["-y", "@bytebase/dbhub@latest", "--dsn", "<你的连接串>"]
    }
  }
}
```

配置里也可以用环境变量，例如 `DBHUB_DSN`（Codex 插件默认读取它）。

---

## 6. MCP 工具详解

### 6.1 `execute_sql` — 执行 SQL（默认开启）

执行任意 SQL 语句，支持事务与安全控制。

典型用法（对 AI 说）：

- "看看 users 表里有哪些数据"
- "统计每个渠道的订单数，按金额倒序"
- "把 id=3 的记录状态改成 disabled"

可配置项：

```toml
[[tools]]
name = "execute_sql"
source = "local_pg"
readonly = true     # 只允许只读语句
max_rows = 1000     # 结果行数上限
```

参数占位符（写自定义工具时用）：

| 数据库 | 占位符 |
| --- | --- |
| PostgreSQL | `$1, $2, …` |
| MySQL / MariaDB / SQLite | `?, ?, …` |
| SQL Server | `@p1, @p2, …` |
| Oracle | `:1, :2, …` |
| ClickHouse | `{p1:String}, {p2:UInt32}` |

### 6.2 `search_objects` — 探索库结构（默认开启）

渐进式检索数据库 schema：库、表、列、索引、存储过程等。这是推荐的**第一步**——先让 AI 摸清结构，再写查询，省 token 也更准。

对 AI 说：

- "这个库里有哪些表？"
- "orders 表的字段结构和索引是什么？"
- "找一下和 customer 相关的对象"

### 6.3 `explain_sql` — 查看执行计划（可选开启）

只展示查询计划、**从不真正执行**语句，用于调优慢查询。

```toml
[[tools]]
name = "explain_sql"
source = "local_pg"
```

对 AI 说："EXPLAIN 一下这条慢查询，看看为什么走全表扫描"。

### 6.4 `health_check` — 连接健康检查（可选开启）

报告连接池状态、缓冲区缓存命中率等运维指标。支持 PostgreSQL、MySQL、MariaDB、SQL Server、Oracle（SQLite 不支持）。

```toml
[[tools]]
name = "health_check"
source = "local_pg"
```

### 6.5 自定义工具（Custom Tools）

把常用的参数化 SQL 注册成独立 MCP 工具，AI 调用更稳定、语义更清晰：

```toml
[[tools]]
name = "salary_search"
description = "按薪资区间查询员工"
source = "local_pg"
readonly = true
max_rows = 100
statement = """
  SELECT e.emp_no, e.first_name, e.last_name, s.amount AS salary
  FROM employee e
  JOIN salary s ON e.emp_no = s.emp_no
  WHERE s.amount >= $1
    AND ($2::int IS NULL OR s.amount <= $2)
  ORDER BY s.amount DESC
  LIMIT 100
"""

[[tools.parameters]]
name = "min_salary"
type = "integer"
description = "最低薪资（必填）"
required = true

[[tools.parameters]]
name = "max_salary"
type = "integer"
description = "最高薪资（选填）"
required = false
```

---

## 7. 护栏与安全（重要）

1. **只读模式**：给 `execute_sql` 设 `readonly = true`，禁止写操作；支持按数据库设置允许语句白名单。
2. **行数限制**：`max_rows` 防止一次拉回百万行撑爆上下文。
3. **查询超时**：`query_timeout = 60`（秒，SQLite 除外）防止 runaway 查询。
4. **连接池限制**：`pool_max_connections = 5`（每个数据源默认 10）。

> ⚠️ **只读模式是护栏，不是权限边界。** 真正的安全做法是：用**最小权限的只读数据库账号**连接生产库，而不是依赖 DBHub 的开关。

其他安全建议：

- 生产库走 SSH 隧道，并配置 `ssh_host_key_fingerprint` 校验堡垒机指纹
- 用 `sslmode = "verify-ca"` / `verify-full` 做证书与主机名校验
- 敏感密码优先用环境变量引用（如 `password = "${PG_PASSWORD}"`），不要明文提交到 git
- 给非技术人员开放时，只暴露只读视图（view）对应的数据源

---

## 8. Workbench 网页工作台

DBHub 内置 Web 界面，不依赖任何 MCP 客户端：

```bash
npx -y @bytebase/dbhub@latest --transport http --port 8080 \
  --config ./dbhub.toml
```

浏览器打开 `http://localhost:8080`，可以：

- 可视化执行 SQL 并查看结果
- 运行自定义工具
- 查看请求追踪（Request Traces）：每条 SQL 的耗时、来源客户端

适合调试连接串、验证配置是否正确。

---

## 9. 实战示例

以 Claude Code + 本地 PostgreSQL 为例：

```bash
# 1. 注册 MCP
claude mcp add dbhub -- npx -y @bytebase/dbhub@latest \
  --dsn "postgres://postgres:postgres@localhost:5432/myapp"

# 2. 进入 Claude Code
claude
```

在对话中：

```
你: 帮我看看这个数据库的表结构
    → AI 调用 search_objects

你: orders 表里最近 7 天每天的订单金额是多少？
    → AI 调用 execute_sql 执行聚合查询

你: 这条查询有点慢，帮我看下执行计划
    → AI 调用 explain_sql
```

也可以先用演示模式零成本体验完整流程：

```bash
npx -y @bytebase/dbhub@latest --demo
```

---

## 10. 常见问题排查

| 现象 | 排查方向 |
| --- | --- |
| 客户端里看不到 dbhub | 配置改完要**重启客户端**；确认 JSON 语法正确、`npx` 在 PATH 中 |
| 启动报 Node 版本错误 | 需要 Node ≥ 22.5.0：`node -v` |
| 连接超时 | 检查 host/port/防火墙；远程库可设 `lazy = true`、`connection_timeout = 30` |
| 密码里的特殊字符导致连接失败 | 改用 TOML 分项参数写法，或对 DSN 做 URL 编码 |
| 写操作被拒绝 | 源上配置了 `readonly = true`，这是预期行为；确认是否需要放开 |
| 需要看到底发生了什么 | 加 `--config` 用 Workbench 查看 Request Traces，或查看客户端 MCP 日志 |
| 替换已废弃的 `@modelcontextprotocol/server-postgres` | 把 package 换成 `@bytebase/dbhub@latest`，`--dsn` 直接沿用原 `postgresql://` 连接串即可；注意老服务默认只读，DBHub 需显式 `readonly = true` |

---

## 11. 参考资料

- 项目仓库：<https://github.com/bytebase/dbhub>
- 官方文档站：<https://dbhub.ai>
- 多数据库 TOML 配置：<https://dbhub.ai/config/toml>
- 命令行参数：<https://dbhub.ai/config/command-line>
- 只读模式：<https://dbhub.ai/config/read-only-mode>
- 完整配置示例：[`dbhub.toml.example`](https://github.com/bytebase/dbhub/blob/main/dbhub.toml.example)
- Docker 部署：<https://dbhub.ai/installation>
