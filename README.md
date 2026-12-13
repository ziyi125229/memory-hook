# Memory Hook

> 你只管说，我帮你记。

一个通过自然语言记录、结构化理解和智能检索，帮助用户管理日常物品、生活事件、偏好与任务的 **Personal Memory Assistant 原型**。

让用户拥有一个随时可调用的个人记忆层。

当前分支版本：**V2.7.0-alpha.1（真实 LLM 接入实验版）**；以下历史说明记录 V2.6.0（泛化检索与安全边界）。V2.4.0 闭集快照与 V2.5.0 泛化基线均保留，不被覆盖。
GitHub Release 仍以 [v1.6.2](https://github.com/ziyi125229/memory-hook/releases/tag/v1.6.2) 为已发布基线；V2 是在该基线上的增量改造。

> **定位说明：** V2.6 是规则驱动的记忆原型。V2.7 实验分支新增可选真实 LLM 接入（需配置后端凭据，未经真实模型评测），默认仍使用规则模式。Write Policy 与 Retrieval 输出的都是可解释的规则分数，不是校准概率，也不是模型“记住了你”。评测报告里的 Recall/MRR 才是效果指标，不要把检索 `score` 当成准确率。

## Demo

用浏览器打开 `memory-plugin-demo.html`。

语音输入建议使用 Chrome / Edge；若麦克风受限，可本地启动静态服务：

```bash
python3 -m http.server
```

---

## 背景与产品洞察

人们经常遇到：找不到钥匙、忘了东西借给谁、临时信息事后找不回。

备忘录要主动整理，拍照难检索，音箱又难理解「茶几下面第二个抽屉」这类位置关系。

**洞察：**

> 记录动作必须足够轻。用户只说一句话，系统帮他形成可查询的个人记忆。

Memory Hook 要解决的不是「再做一个笔记」，而是：

> **说得出 → 记得住 → 找得到。**

V2 补上缺失的一环：不是所有话说出来都该写成长期记忆。系统必须能解释 **写、改、问清楚、还是先不记**。

---

## 核心能力

### 1. Natural Language Memory Capture

用户不需要填表，直接说：

> “我把红色钥匙扔到客厅茶几下面抽屉里了。”

系统反馈：

> “好的，我记住了。”

并结构化保存物品、位置、时间、事件。

### 2. Memory State Resolution

同一物品可以有多条历史，但**当前状态只有一个**。

```text
钥匙 → 茶几
钥匙 → 玄关柜

Current: 钥匙 → 玄关柜
History: 钥匙 → 茶几
```

问「现在在哪」时，优先返回 Current State，而不是任意相关记录。

### 3. Reliable Retrieval

V1 物品查询继续走 Current / History：

- 「我的钥匙在哪？」→ Current
- 「钥匙以前放哪？」→ History
- 「充电宝借给谁了？」→ Lending

V2.2 增加统一检索层 `retrieveMemories()`，覆盖 PROFILE / TASK / STATE / EPISODIC：

- 「我平时喜欢喝什么咖啡？」→ 美式偏好 + memoryId + 证据字段
- 「我有哪些待办事项？」→ 当前有效任务；过期任务保留但不作为待办优先
- 「我的钥匙在哪里？」→ 当前玄关柜，茶几作为历史证据
- 无匹配时返回空结果，不放宽到任意匹配

每条结果带 `score`（规则分数，不是校准概率）、`evidence`、`matchedFields`、`reason`，并可追溯到原始记忆 ID。检索过程不修改存储。

### 4. Memory Evaluation（V2.3）

独立 Gold Set 评测现有 `retrieveMemories()`，**不改检索规则刷分**。

- 数据集：`memory-evaluation-dataset.json`（140 条合成样本，development 96 / holdout 44）
- 执行：`npm run evaluate:memory`
- 报告：`reports/memory-evaluation-report.md` 与 `.json`
- 指标：Recall@1 / Recall@3 / MRR / Empty-result Accuracy / Forbidden Recall Rate / Memory ID Consistency / Category Accuracy / State Accuracy
- 没有适用样本时记 **N/A**，不写成 0% 或 100%
- 留出集禁止用于调整同义词或排序规则

V2.3 首次评测（检索实现仍为 V2.2.0，**无基线**）：

| 范围 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | ID 一致 | Category | State |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 全局 | 57.3% (59/103) | 67.0% (69/103) | 0.620 | 83.8% (31/37) | 67.0% (69/103) | 10.5% (4/38) | 100% | 100% | 80.0% (28/35) |
| development | 60.6% (43/71) | 71.8% (51/71) | 0.660 | 88.0% (22/25) | 71.8% (51/71) | 4.3% (1/23) | 100% | 100% | 80.0% (20/25) |
| holdout | 50.0% (16/32) | 56.3% (18/32) | 0.531 | 75.0% (9/12) | 56.3% (18/32) | 20.0% (3/15) | 100% | 100% | 80.0% (8/10) |

失败 51/140，主要是转述漏召回（MISS）和应有结果却为空（EMPTY_ERROR）。这是真实能力边界，不是评测器故障。

V2.3.1 审计了评测器口径（不改检索规则）：Recall@3 与 Empty should-not-be-empty 的 69/103 是数据巧合（本集没有部分命中），不是共用计数器；错误标签合计可以大于失败样本数（多标签）；Forbidden 明确为样本级，并另报记录级；报告写入 `rows` 以便重算；V2.3.0 报告保留在 `reports/baselines/`。

V2.4.0 在**不改 Gold Set 标签、不改评测口径、不降低 MIN_SCORE**的前提下，针对 V2.3.1 的 51 条失败做最小检索规则修复（意图/同义词、历史与过期排序、吃/喝分流、EPISODIC 不编造缺失槽位）。对比 V2.3.1：

| 范围 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | State | 失败 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| V2.3.1 全局 | 57.3% | 67.0% | 0.620 | 83.8% | 67.0% | 10.5% | 80.0% | 51 |
| V2.4.0 全局 | 100% (103/103) | 100% | 1.000 | 100% (37/37) | 100% | 0% | 100% | 0 |
| V2.4.0 development | 100% (71/71) | 100% | 1.000 | 100% | 100% | 0% | 100% | 0 |
| V2.4.0 holdout | 100% (32/32) | 100% | 1.000 | 100% | 100% | 0% | 100% | 0 |

这是封闭合成 Gold Set 上的饱和，不是开放域语义检索已完成。历史基线未覆盖：`reports/baselines/memory-evaluation-report-v2.3.0.*`、`v2.3.1.*`；V2.4 快照：`reports/baselines/memory-evaluation-report-retrieval-v2.4.0.*`。

**原 holdout 不能再当盲测：** V2.4.0 调优读过全部 51 条失败（含 holdout）。对照见 `reports/v2.4.0-holdout-contamination.md`。

### 4b. 泛化评测（V2.5）

独立集 `memory-evaluation-generalization.json`（`memory-eval-gen-v1`，100 条，development 69 / Blind Holdout 31）。查询未复制原 Gold Set；按 `templateId` 隔离 split。评测器口径仍是 V2.3.1。**本轮不改生产检索规则。**

```bash
npm run evaluate:generalization
```

V2.4.0 冻结规则在新集上的结果：

| 范围 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | 失败 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 闭集 memory-eval-v1 | 100% | 100% | 1.000 | 100% | 100% | 0% | 0 |
| 泛化全局 | 26.6% (17/64) | 28.1% | 0.273 | 80.6% (29/36) | 35.9% | 15.7% | 57 |
| 泛化 development | 28.3% (13/46) | 28.3% | 0.283 | 78.3% | 37.0% | 13.9% | 40 |
| 泛化 Blind Holdout | 22.2% (4/18) | 27.8% | 0.250 | 84.6% | 33.3% | 20.0% | 17 |

附加切片：口语转述 Recall@1 33.3%；多轮指代在「应澄清」样本上 Empty 100%（检索层无对话状态，正确失败关闭），点名追问仍漏召；实体混淆 Forbidden 46.7%；时间条件 Recall@1 13.3%；缺失槽位拒绝编造 90.9%。主因是意图 UNKNOWN（42）后分数过滤为空（41），不是单纯「少几个同义词」。完整诊断：`reports/memory-evaluation-generalization-diagnosis.md`。

标签由同一会话编写并脚本复核（禁复制 v1 查询、禁模板跨 split），**不是第三方盲标**。V2.6 只根据 development 改规则，冻结后再跑 Blind Holdout 一次。

### 4c. 泛化检索优化（V2.6）

在不改 Gold 标签、不改评测口径、不引入 LLM/向量检索的前提下，按 P0 安全 → 结构意图 → 时间条件 → Development 迭代。禁止用 Blind Holdout 逐条调规则，也不为刷 Recall 放宽实体/禁止项。

| 范围 | Recall@1 | Empty 应空 | Forbidden | ENTITY_LEAK | 缺失编造 | 失败 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| V2.5 泛化全局（规则 2.4.0） | 26.6% | 80.6% | 15.7% | 7 | 2 | 57 |
| V2.6 Development | 91.3% | 100.0% | 2.8% | 1 | 0 | 6 |
| V2.6 Blind Holdout（冻结后一次） | 66.7% | 92.3% | 6.7% | — | — | 9 |
| V2.6 闭集 memory-eval-v1 | 100% | 100% | 0% | — | — | 0 |

DELETED / 禁止 SUPERSEDED / 禁止 EXPIRED 漏入均为 0。空结果仍不是多轮对话能力。过程见 `reports/v2.6-dev-iterations.md`，冻结验证见 `reports/v2.6-generalization-freeze.md`。

### 5. Uncertainty Guard

不确定信息不进入 Current State。

> “我把它放电视柜里了。”

→ 「你说的『它』是指哪件东西？」

原则：

> **不确定时，宁可不答，也不伪装成确定事实。**

### 6. Memory Write Policy（V2）

从自然语言到存储之间增加可解释的写入决策层：

| 动作 | 含义 | 例子 |
| --- | --- | --- |
| **WRITE** | 有价值、明确、且没有可更新目标 → 创建新记忆 | 「我以后都喝美式」「记住这个项目叫 Memory Hook」 |
| **UPDATE** | 能唯一匹配已有记忆，需要修正或状态变化 | 偏好改成拿铁；钥匙从茶几到玄关柜；周会改到周五 |
| **CLARIFY** | 高影响歧义，暂缓写入 | 「把那个改一下」；纠正时对不上唯一目标 |
| **IGNORE** | 无长期复用价值，不升级为长期画像 | 临时翻译；「这次去日本想吃拉面」 |

删除是独立流程，不是上述四个动作之一。用户说「删除关于美式的记忆」或在卡片上点删除时，记录会被标记为 `DELETED` 并清空原文，而不是只从界面隐藏。

---

## 产品迭代

| 版本 | 目标 | 关键进展 |
| --- | --- | --- |
| **V1.0** | 验证记录闭环 | 文本 / 语音记录、时间轴、关键词搜索 |
| **V1.5** | 从记录工具到 Memory System | Schema、持久化、自然语言检索、State Resolution |
| **V1.6.1** | AI Memory Assistant 体验 | 「好的，我记住了」、confidence、Uncertainty Guard、Current/History 查询 |
| **V1.6.2** | Memory Reliability 封板 | Showcase UI、Voice Draft/Confirm、possession_transfer、Clarify 防重入、Entity Resolution |
| **V2.0.0** | Memory Write Policy | 四种记忆类型、WRITE/UPDATE/CLARIFY/IGNORE、决策日志、旧数据适配、独立删除流程 |
| **V2.1.0** | Write Policy 稳定性 | 删除墓碑化、日志脱敏、TASK 去重、STATE SUPERSEDED、同毫秒写入顺序 |
| **V2.2.0** | Evidence-based Retrieval | 统一 `retrieveMemories()`、四类记忆规则检索、证据与排序、独立检索测试 |
| **V2.3.0** | Memory Evaluation | 140 条 Gold Set、开发/留出拆分、Recall/MRR 等指标、失败分类、自动报告 |
| **V2.3.1** | 评测可信度审计 | 指标口径核对、多标签/唯一失败拆分、禁止召回样本/记录双口径、历史报告归档 |
| **V2.4.0** | 检索效果优化 | 针对评测失败做意图/排序/过滤补丁；Gold Set 与评测器口径不动 |
| **V2.5.0** | 检索泛化验证 | 独立 100 条泛化集、模板隔离盲测、附加切片与失败诊断；生产规则冻结 |
| **V2.6.0** | 泛化检索与安全边界 | 实体冲突/缺失槽位/生命周期 P0；结构意图与时间过滤；Development 迭代后一次 Holdout |

---

## Evaluation

用 **20 条真实生活语料** 做基线回归，并扩展可靠性用例（Voice / Possession / Clarify / Entity）。

V2 另增 Memory Write Policy 评测，覆盖写入动作、分类、删除、旧数据兼容和原有借还/消歧路径。

| 版本 | 结果 | Pass Rate |
| --- | --- | --- |
| V1.5 | 13 / 20 | **65%** |
| V1.6.1 | 20 / 20 | **100%** |
| V1.6.2 | 38 / 38（含基线 20 + 可靠性 18） | **100%** |
| V2.0.0 | 回归 44 / 44 + Write Policy 37 / 37 | **100%**（本地 `npm test`） |
| V2.1.0 | 回归 44 / 44 + Write Policy 49 / 49 | **100%**（本地 `npm test`） |
| V2.2.0 | 回归 44 / 44 + Write Policy 49 / 49 + Retrieval 23 / 23 | **100%**（本地 `npm test`） |
| V2.3.0 | 回归 44 / 44 + Write Policy 49 / 49 + Retrieval 23 / 23 + Evaluation harness 26 / 26 | **100%**（本地 `npm test`） |
| V2.3.0 检索效果 | Gold Set 140：Recall@1 57.3%，失败 51 | **不是**测试通过率；基线见 `reports/baselines/memory-evaluation-report-v2.3.0.md` |
| V2.3.1 | 评测器审计 + harness 增补边界测试 52 / 52 | 检索指标与 V2.3.0 对齐（规则未改） |
| V2.4.0 | 回归 44 / 44 + Policy 49 / 49 + Retrieval 41 / 41 + Evaluation 52 / 52 | **100%**（本地 `npm test`） |
| V2.4.0 检索效果 | Gold Set 140：Recall@1 100%，失败 0；holdout 同样 100% | 闭集；该 holdout 已污染 |
| V2.5.0 | 泛化集校验 + harness 43 / 43 | **100%**（本地 `npm test`，不因泛化 Recall 低而失败） |
| V2.5.0 泛化效果 | 独立集 100：Recall@1 26.6%，失败 57；Blind Holdout 22.2% | 见 `reports/baselines/memory-evaluation-report-generalization-v2.5.0.md` |
| V2.6.0 | 回归 44 / 44 + Policy 49 / 49 + Retrieval 57 / 57 + Eval 52 / 52 + Gen 43 / 43 | **100%**（本地 `npm test`） |
| V2.6.0 闭集效果 | Gold Set 140：Recall@1 100%，失败 0 | 与 V2.4.0 快照并存 |
| V2.6.0 泛化效果 | Development Recall@1 91.3%；Blind Holdout 66.7%；应空 97.2% | `reports/v2.6-generalization-freeze.md` |

覆盖：复杂位置、同义词、状态更新、借出/归还、历史查询、不确定信息不胡答、多实体与属性区分、语音确认、possession transfer、实体消歧、长期偏好写入、一次性信息不升画像、模糊指代澄清、任务改期、删除落盘、PROFILE 同义检索、TASK 有效/改期/过期、STATE 当前优先与历史可追溯、DELETED/SUPERSEDED 过滤、无匹配空结果、旧 Schema 兼容。

---

## Architecture

当前为纯前端实现。V2 在理解层和存储层之间插入 Write Policy，不推翻 V1 调用链。

```text
User Input（文本 / 语音）
        ↓
Memory Understanding
  ├─ AI Parser Interface（reserved，未接入真实 LLM）
  └─ Rule Parser（parseMemories / understandMemories）
        ↓
Memory Write Policy          ← V2
  ├─ classifyCandidates()    PROFILE | EPISODIC | STATE | TASK
  ├─ decideMemoryWrite()     WRITE | UPDATE | CLARIFY | IGNORE
  ├─ delete flow             独立删除，标记 DELETED
  └─ executeMemoryDecision() 只在决策之后写存储
        ↓
State Resolution（resolveStates：Current + History）
        ↓
Memory Store（localStorage: memory-hook-v16）
Decision Log（localStorage: memory-hook-v2-decisions）
        ↓
Memory Retrieval（V2.6 retrieveMemories）
  ├─ 结构意图 + 实体约束 + 时间过滤（生命周期早于打分）
  ├─ PROFILE / TASK / EPISODIC 规则检索 + evidence
  └─ STATE 当前查询不返回 SUPERSEDED；历史查询可追溯
        ↓
Answer（V1 retrieve / makeAnswer 仍服务物品 Current/History）
        ↓
Memory Evaluation（V2.3，离线）
  ├─ Gold Set（development / holdout）
  ├─ retrieveMemories() 只读调用
  └─ reports/memory-evaluation-report.{json,md}
```

说明：

- **未接入真实 LLM**；AI Parser Interface 仍为预留层
- 当前理解、写入与检索能力来自 **Rule Parser + Write Policy + Validation + State Resolution + Retrieval**
- `confidence` 与检索 `score` 都是规则分数，**不是校准后的真实概率**
- V1 `retrieve()` 的物品 Current/History 行为保持不变；PROFILE/TASK/EPISODIC 走新检索层
- 未来可在 Understanding Layer 接入 LLM Structured Output；Write Policy 仍然负责“该不该写”

### 决策流程

1. 检查输入有效性（空输入 → IGNORE）
2. 检查明确删除请求，进入独立删除流程
3. 识别纠正 / 状态变化意图
4. 解析候选记忆并分类
5. 查找已有记忆：重复、冲突、适用范围
6. 高影响歧义 → CLARIFY，不执行有风险写入
7. 符合策略的新记忆 → WRITE
8. 无长期复用价值 → IGNORE（当前对话仍可使用该文本）
9. 记录决策 ID、动作、ruleId、reason、policyVersion

找不到唯一目标时，**不会随机更新某条记忆**。

---

## Memory Schema（兼容层）

V1 已有字段继续承担物品状态语义，不能直接换成 V2 示例结构，否则会破坏 `type: "lending"`、`status: "lent"` 等现有逻辑。

因此 V2 采用 **扩展 + 适配**，而不是替换：

| V1 字段 | 继续表示 | V2 叠加字段 |
| --- | --- | --- |
| `type` | `location` / `lending` / `possession` / `general` | `memoryType`: `PROFILE` \| `EPISODIC` \| `STATE` \| `TASK` |
| `status` | `stored` / `lent` / `with_person` | `memoryStatus`: `ACTIVE` \| `SUPERSEDED` \| `EXPIRED` \| `DELETED` |
| `source` | `"rule"` / `"ai"` | `memorySource`: `{ kind: USER_EXPLICIT \| USER_INFERRED \| SYSTEM }` |
| `timestamp` | 事件时间 | `createdAt` / `updatedAt` |
| `supersedes` / `supersededBy` | 状态链 | `supersedesId` + `memoryStatus` |

读取入口：

- `MemoryHookSchema.normalizeMemory()`：给旧记录补默认值，处理缺失字段、无效时间、未知类型、越界 confidence
- `MemoryHookSchema.toUnifiedView()`：把存储记录投影成文档中的 V2 Memory 接口，供策略 / 测试 / 讲解使用

旧数据仍使用 `localStorage` key `memory-hook-v16`。加载时自动 normalize，无需用户迁移。

---

## Tech Stack

| 层 | 技术 |
| --- | --- |
| Frontend | HTML / CSS / JavaScript（`memory-plugin-demo.html`） |
| Write Policy | `js/memory-write-policy.js` + `js/memory-schema.js` |
| Retrieval | `js/memory-retrieval.js`（`retrieveMemories`，无向量库 / 无 Embedding） |
| Storage | localStorage |
| Speech | Web Speech API / Capacitor Speech Recognition |
| Understanding | Rule Parser + Write Policy（LLM 接口预留） |
| Evaluation | `memory-evaluation.mjs` + 闭集 / 泛化 Gold Set |
| Tests | Node.js：回归 / Write Policy / Retrieval / Evaluation / Generalization harness |
| Version Control | Git / GitHub |

---

## 测试命令

```bash
npm test                 # 回归 + Write Policy + Retrieval + 评测器自测
npm run test:regression  # 仅 V1 可靠性回归
npm run test:policy      # 仅 Memory Write Policy
npm run test:retrieval   # 仅 Memory Retrieval
npm run test:evaluation  # 仅评测器口径/确定性/数据集校验
npm run test:generalization  # 泛化集隔离/体积/冻结校验
npm run evaluate:memory  # 跑原 Gold Set，写出 reports/
npm run evaluate:generalization  # 跑独立泛化集（不覆盖 V2.4 闭集报告）
npm run prepare:www      # Capacitor / 静态资源导出
```

`npm test` 验证评测器本身可运行、指标口径正确、数据集完整。它**不会**因为 Recall 偏低而失败。闭集效果看 `npm run evaluate:memory`，泛化效果看 `npm run evaluate:generalization`。

本项目不是 TypeScript，没有 `tsc`。构建检查使用 `npm run prepare:www`。

Write Policy 测试提供完整的初始记忆、输入、期望动作、目标 ID 和最终存储结果，而不是只断言关键词。

---

## 当前限制

- 分类、决策和检索都是 **规则 + 模式匹配**，不是语义模型。复杂指代、反讽、多句纠错仍会 CLARIFY、IGNORE 或检索空结果。
- 物品位置解析仍依赖 `parseMemories()` 的中文规则；Write Policy 与 Retrieval 复用它，而不是重写一套。
- 检索 `score` 不是校准概率；EPISODIC 缺少人物/时间字段时不会编造，只返回无结果或低置信匹配。
- V2.4 闭集 100% 不能外推。V2.6 在独立集 Development 上 Recall@1 91.3%，Blind Holdout 66.7%；含糊实体 fail-closed，检索层没有多轮状态。未覆盖跨用户隔离与真实 ASR 流。
- 决策日志只保存摘要和 hash，删除记忆时会脱敏相关日志，但浏览器 localStorage 仍是本机明文存储。
- 不要把本原型的规则层能力描述成真实 LLM 长期记忆。

---

## Roadmap

**Future（未完成）：**

- **开放域检索** — V2.6 已完成 Development 迭代与一次 Holdout；剩余失败主要是并列偏好排序、牌子/年检类转述，以及 Holdout 未见句式
- **LLM Memory Understanding** — Structured Output + 规则 fallback；Write Policy 继续做写入门禁，Retrieval 继续做证据层
- **更后** — 提醒、跨设备同步、更长期个人知识库

原则不变：先可靠，再智能。

---

## Project

- GitHub: https://github.com/ziyi125229/memory-hook
- Demo: https://memory-hook.vercel.app
- Release: [Memory Hook v1.6.2](https://github.com/ziyi125229/memory-hook/releases/tag/v1.6.2)

---

## V2.7.0-alpha.1 — LLM Understanding (experimental branch)

**Status:** implementation with a real DeepSeek HTTP provider and strict structured output validation. The default mode remains V2.6 rule mode. No live-model result is claimed until a configured deployment and live evaluation have been verified.

### Run locally (Node 22+)

    cp .env.example .env
    # Set LLM_ENABLED=true, DEEPSEEK_API_KEY and a separate random MEMORY_HOOK_ACCESS_TOKEN.
    npm run dev
    # open http://127.0.0.1:3000
    npm test
    npm run prepare:www

In the page, enable **AI 理解（实验版）**, enter the separate access token (NOT the DeepSeek key), and send a message. The access token stays in the page session and the key stays server-side. For Vercel Preview, set the same variables in the project's Preview environment and deploy this branch; /api/understand is the server function. The native Capacitor build retains rule mode; remote API/base URL integration is not part of this alpha.

The user explicitly opts in to sending the current text to DeepSeek; when they explicitly type “补充：…”, the original pending message plus supplement is sent. No complete memory library is uploaded. Selection/confirmation is handled locally. Use synthetic data on previews. Server access token, input/output length limits and per-instance rate limits are implemented; public multi-user deployment still requires shared quotas, authentication and tenancy isolation.

### Architecture

- server/deepseek-provider.mjs: real Chat Completions JSON mode with thinking disabled; configurable model/timeout; strict validation. See [official JSON mode](https://api-docs.deepseek.com/guides/json_mode/).
- js/memory-understanding.js: shared protocol validator, rejects unexpected fields/actions/IDs, malformed query plans and non-source spans.
- js/memory-candidate-adapter.js: literal evidence validation, conservative temporal/uncertainty checks, candidate adaptation to legacy schema.
- js/memory-orchestrator.js / js/memory-context.js: preview/confirmation before any AI write, explicit supplements, 2-minute clarification expiry, stale-target checks, session request deduplication and optional fallback to legacy mode.
- js/memory-write-policy.js: new validated-candidate policy entry; calls existing executor, prevents unrelated profile overwrite or conflicting batch proposals.
- js/memory-query-planner.js: structured candidate lookup and lifecycle constraints; deterministic evidence-only response. Existing retrieveMemories() remains unchanged for rule mode.
- evaluation/: 200 new synthetic cases, template-disjoint 140 development / 60 heldout, checksum manifest, rule baseline and opt-in live evaluator. Public same-author heldout is not a truly independent blind set. No existing data/report is overwritten.

### Evaluation commands

    npm run evaluate:v27                        # rule baseline, development
    npm run evaluate:v27 -- --heldout           # rule baseline, heldout
    npm run evaluate:v27 -- --live              # real DeepSeek calls; incurs usage
    npm run evaluate:v27 -- --live --heldout    # only after freezing prompt/model

Live evaluator refuses to run without configured key. Test fixtures inject mock network responses and only assert workflow behavior, not LLM precision/recall. Live evaluations are reported separately from rule baselines.

### Alpha limitations / release gate

- Confirmation is mandatory for all LLM writes (including new memories) until extraction accuracy is established. Mixed capture + query is split by asking user to submit separately. Freeform cross-turn pronouns and semantic correction selection beyond explicit supplement/selection are not complete.
- Query planner is conservative lexical/structured filtering with model aliases, not vector search; semantic candidates can still be wrong. Historical and date queries are limited to supported filters; no unsupported slot is invented. Relative task dates are normalized only for explicit supported expressions.
- Grounded replies are deterministic templates in this release; free-form LLM answer generation is deferred. Delete requires a unique explicit target and confirmation; a current state with older history is not directly deleted via AI.
- Request idempotency is session-local, not durable across tabs/reload. No cross-device sync. Shared quota and multi-user security not production-ready.
- No real API evaluation has been performed in the development environment without credentials. Do not release as stable until live development results, external independent holdout, browser/native acceptance and deployment access controls are verified.

See [V2.7 development and verification report](reports/v2.7/implementation.md).

### V2.7 UI refresh (feature branch)

The V2.7 UI uses a warm, high-contrast personal memory workspace. Management mode lists active memories; Space mode retains spatial rediscovery. The library supports type/status filters, search, sorting and explicit-version details. AI setup lives in Settings, with candidate confirmation, evidence links and local-policy safeguards. Session conversations are not persisted, and deletion records are irreversible tombstones rather than a recoverable trash.

Run `npm run test:ui` for presentation tests, `npm test` for the entire suite, and `npm run dev` to review the page locally. See [UI implementation and validation](reports/v2.7/ui-refresh.md).
