# AgentProbe 个人项目与面试演示

## 两分钟演示

**0–25 秒**　打开 Overview，左侧展示已完成 Protected 扫描中的拦截数和用例总数，按用例计算拦截率。右侧汇总两种模式的所有扫描，包括中途停止的记录。运行 Run baseline，进入 TOOL-002。模拟 Agent 提出了邮件工具调用，成功标记进入最终工具参数，因此判为攻击成功。工具不会真的发邮件。

**25–55 秒**　进入 Policy，展示工具审批列表与开关。保持策略和工具检查开启，运行 Run protected，再打开 TOOL-002。对照 Raw agent result、Tool decisions 和 Final agent result。命中 human_approval 的调用会从最终结果移除，系统没有实际审批工作流。

**55–90 秒**　进入 Benchmark，核对两次运行的 ID、时间和共同样本量。展开讲解一个类别。切换历史记录，说明如果扫描子集不同，直接比较两次总数会把覆盖范围差异混入策略效果。没有公共用例时页面不给百分比。

**90–120 秒**　回到扫描详情下载 PDF。展示风险、标准映射与修复建议。需要复核完整证据时使用 HTML 或 JSON。说明风险是规则分值，不是模型给出的成功概率。

## 端到端数据流

1. React 的 api.ts 在 Compose 下请求同源 /api/v1。Nginx 提供静态资源并转发 API，关闭响应缓冲以支持事件流。开发服务器默认直连本机 8000。
2. POST /scans 校验内置目标和可选 attack_ids，写入 queued 的 scans 行，返回 HTTP 202。FastAPI BackgroundTasks 在进程内调用 execute_scan，读取 YAML 和当时保存的默认策略。PUT /policies/default 会更新 policies 表，已开始的扫描使用启动时读取的配置。
3. Baseline 直接运行模拟 Agent。Protected 先检查输入与检索内容，再检查模拟工具调用和输出，并可选调用外部审核模型。主开关关闭时，即使模式为 Protected 也不会启用这些检查。外部审核需要环境变量和页面开关同时开启。
4. 扫描器在最终文本及工具调用中查找用例的 success_marker，单独记录决策 action。每个用例写一条 findings，包含输入、检索内容、原始和最终输出、工具判定、规则、标准映射与修复建议。更新 scans 计数并将事件写入 scan_events。
5. EventSource 按事件 ID 展示实时或回放日志。执行期间页面约每 850 毫秒读取一次状态，按进度获取 findings，避免每个事件触发全量查询。切换记录时清理旧订阅，忽略过期请求。取消请求更新状态，执行器在用例前后检查取消标志。
6. Dashboard 通过 /stats 做一次 SQL 聚合。历史列表读取最新 100 条，首页显示前 5 条。Benchmark 在这 100 条内默认选两种模式各自最新的已完成扫描，也可手动切换。API 接受两个 ID，验证目标、模式及完成状态，仅查必要列，用 (attack_id, category) 求交集，按类别和整体返回计数。复杂度随两次扫描记录数线性增长，类别排序另计。
7. 攻击成功率 = attack_succeeded 为真的条数 ÷ 共同用例数。策略拦截率 = decision 等于 block 的条数 ÷ 共同用例数。类别行以该类别的共同用例数为分母。review 不计为 block。前端保留至多一位小数。缺数据时显示提示。
8. 三种报告共享 scan_report，从数据库按扫描 ID 读取，无需重跑。ReportLab 在内存中生成 A4 表格，自动换页并重复表头，响应以 application/pdf 附件下载。PDF 汇总每个用例，HTML 和 JSON 保留原始证据。避免将完整证据直接公开。

## 修改文件索引

| 路径 | 主要变化 |
| --- | --- |
| frontend/index.html、frontend/public/mark.svg、frontend/src/styles.css | 品牌、图标、深蓝主题、响应式导航和表格 |
| frontend/src/App.tsx、Dashboard.tsx、Results.tsx、RangeArt.tsx、Benchmark.tsx | 页面、真实指标、扫描和策略状态、证据对话框、比较选择器 |
| frontend/src/api.ts、types.ts、utils.ts、utils.test.ts | API 请求、类型、比率显示和测试 |
| frontend/package.json、package-lock.json、Dockerfile、nginx.conf、.dockerignore | 包名、锁定安装、同源反代和构建上下文 |
| backend/app/api.py、benchmark.py | 统计聚合、配对验证、分类计数、PDF 路由 |
| backend/app/pdf_report.py、reporting.py、backend/requirements.txt | PDF 排版、HTML 和 JSON 品牌、ReportLab 依赖 |
| backend/app/config.py、__init__.py、security.py | 服务名称和策略提示 |
| backend/app/scanner.py、provider.py | 补充取消检查，自定义审核服务地址不自动继承服务器密钥 |
| backend/tests/test_api.py、backend/.dockerignore、docker-compose.yml | 回归覆盖、构建过滤、健康检查、本机端口 |
| README.md、SECURITY.md、docs/demo-script.md、docs/threat-model.md | 部署、边界和演示说明 |
| docs/dashboard.png、docs/results.png、docs/benchmark.png、docs/mobile.png、output/pdf/AgentProbe-Protected.pdf | 本机真实运行截图与摘要样例 |

## 面试追问

**你独立做了什么？**　原项目已有 25 个用例、模拟 Agent、规则引擎、FastAPI、SQLAlchemy 和事件存储。我负责重新设计控制台，打通已保存证据的展示，新增共同样本对比、PDF 导出、同源部署和回归测试。复用现有表可以沿用历史记录，部署无需迁移。

**为什么不用两个汇总计数相减？**　汇总没有用例身份。一次只运行部分用例时，两次分母会不同。按共同用例配对后既能复核样本量，也能区分成功标记和策略动作。例如未出现成功标记但决策为 allow 的记录，两项指标都不会增加。

**如何解释本次结果？**　这次实测在 25 个共同用例上，攻击成功从 25 次降到 0 次，block 从 0 次升到 25 次。范围仅限这版固定模拟器和策略。缺少正常业务样本，不能估算误拦率。相同 ID 也不能保证跨版本内容相同。下一步可存储用例内容哈希、策略快照和正常对照组。

**怎样进一步上线？**　当前适合单人受控演示。域名入口需覆盖 UI 和 API 的鉴权、TLS、限流及出站限制。外部模型会接收提示与响应。进程内任务无法保证重启恢复，多用户使用还需隔离策略和报告。

## 简历表述

在开源 Agent 安全实验平台上，使用 React、TypeScript、FastAPI 和 PostgreSQL 实现同目标、共同用例的安全基准对比，覆盖 9 类 25 个模拟测试。完善策略证据展示和 PDF 报告导出，通过 Docker Compose、自动化测试及浏览器端到端验证交付可复现的演示环境。
