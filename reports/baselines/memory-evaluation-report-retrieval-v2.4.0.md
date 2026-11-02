# Memory Hook Memory Evaluation

- 数据集版本：`2.3.0` (`memory-eval-v1`)
- 检索实现版本：`2.4.0`
- 评测器版本：`2.3.1`
- 样本总数：**140**（development 96 / holdout 44）
- 规则 `score` 只用于排序，**不是**校准概率或准确率。
- 失败样本（unique）：**0**；错误标签合计（多标签）：**0**。
- 指标已用逐样本 `rows` 重算核对：**一致**。

## 各类别样本数

| 类别 | 样本数 |
| --- | ---: |
| PROFILE | 24 |
| TASK | 22 |
| STATE | 24 |
| EPISODIC | 16 |
| EMPTY | 20 |
| LIFECYCLE | 18 |
| LEGACY | 16 |

## 指标口径

- **Recall@1**：分母=shouldReturnEmpty=false 且 expectedMemoryIds 非空的样本。计算=Top1 memoryId 是否落在 expectedMemoryIds 集合中（Success@1）。多条期望时不要求必须是 expected[0]。
- **Recall@3**：分母=与 Recall@1 相同。计算=按相关性排序的 expectedMemoryIds 前 min(3,|E|) 个是否全部出现在 Top3。不是 Empty should-not-be-empty 的别名。
- **MRR**：分母=与 Recall@1 相同。计算=第一条相关记忆（任一 expectedMemoryId）排名的倒数均值；未召回记 0。不是校准概率。
- **Empty-result Accuracy**：分母=shouldBeEmpty：shouldReturnEmpty=true；shouldNotBeEmpty：false；overall：全部样本。计算=只判断结果是否为空，不判断是否召回了正确记忆。应非空命中 ≠ Recall@3 命中。
- **Forbidden Recall Rate（样本）**：分母=forbiddenMemoryIds 非空的样本数。计算=至少召回一条禁止记忆的样本比例。单位是样本，不是禁止记录条数。越低越好。
- **Forbidden Record Recall Rate（记录）**：分母=这些样本中 forbiddenMemoryIds 的总条数。计算=被召回的禁止 memoryId 条数 / 标注禁止 memoryId 条数。与样本级 Forbidden Recall Rate 分母不同。
- **Memory ID Consistency**：分母=所有返回结果条数。计算=返回 memoryId 能在该样本 memories 中找到的比例。
- **Category Accuracy**：分母=有返回结果且 expectedTypes 非空的样本。计算=Top1 memoryType 落在 expectedTypes 中的比例。
- **State Accuracy**：分母=有返回结果且 expectedCurrentState 为 current 或 history 的样本。计算=Top1 isCurrent 与标注 current/history 一致的比例。
- 没有适用样本时记 **N/A**，不写成 0% 或 100%。

## 全局指标

| 范围 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | ID 一致 | Category | State |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 全局 | 140 | 100.0% (103/103) | 100.0% (103/103) | 1.000 (n=103) | 100.0% (37/37) | 100.0% (103/103) | 0.0% (0/38) | 100.0% (143/143) | 100.0% (103/103) | 100.0% (36/36) |
| development | 96 | 100.0% (71/71) | 100.0% (71/71) | 1.000 (n=71) | 100.0% (25/25) | 100.0% (71/71) | 0.0% (0/23) | 100.0% (99/99) | 100.0% (71/71) | 100.0% (25/25) |
| holdout | 44 | 100.0% (32/32) | 100.0% (32/32) | 1.000 (n=32) | 100.0% (12/12) | 100.0% (32/32) | 0.0% (0/15) | 100.0% (44/44) | 100.0% (32/32) | 100.0% (11/11) |

## 各类别指标

| 范围 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | ID 一致 | Category | State |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PROFILE | 24 | 100.0% (22/22) | 100.0% (22/22) | 1.000 (n=22) | 100.0% (2/2) | 100.0% (22/22) | 0.0% (0/11) | 100.0% (24/24) | 100.0% (22/22) | N/A |
| TASK | 22 | 100.0% (19/19) | 100.0% (19/19) | 1.000 (n=19) | 100.0% (3/3) | 100.0% (19/19) | 0.0% (0/7) | 100.0% (25/25) | 100.0% (19/19) | N/A |
| STATE | 24 | 100.0% (24/24) | 100.0% (24/24) | 1.000 (n=24) | N/A | 100.0% (24/24) | N/A | 100.0% (51/51) | 100.0% (24/24) | 100.0% (24/24) |
| EPISODIC | 16 | 100.0% (10/10) | 100.0% (10/10) | 1.000 (n=10) | 100.0% (6/6) | 100.0% (10/10) | N/A | 100.0% (10/10) | 100.0% (10/10) | N/A |
| EMPTY | 20 | N/A | N/A | N/A | 100.0% (20/20) | N/A | 0.0% (0/5) | N/A | N/A | N/A |
| LIFECYCLE | 18 | 100.0% (14/14) | 100.0% (14/14) | 1.000 (n=14) | 100.0% (4/4) | 100.0% (14/14) | 0.0% (0/13) | 100.0% (19/19) | 100.0% (14/14) | 100.0% (5/5) |
| LEGACY | 16 | 100.0% (14/14) | 100.0% (14/14) | 1.000 (n=14) | 100.0% (2/2) | 100.0% (14/14) | 0.0% (0/2) | 100.0% (14/14) | 100.0% (14/14) | 100.0% (7/7) |

## 生命周期专项

| 项目 | 数量 |
| --- | ---: |
| 含 DELETED 的样本 | 8 |
| DELETED 漏入结果条数 | 0 |
| 含 SUPERSEDED 的样本 | 42 |
| 禁止的 SUPERSEDED 漏入条数 | 0 |
| 含 EXPIRED 的样本 | 11 |
| 禁止的 EXPIRED 漏入条数 | 0 |

## 口径核查

- Recall@3 = 103/103；Empty should-not-be-empty = 103/103。
- Recall@3 与 Empty should-not-be-empty 使用独立计数器。前者要求 expectedMemoryIds 的前 min(3,|E|) 个都出现在 Top3；后者只要求应非空样本实际非空。两者同数时是数据巧合（本集部分命中为 0），不是共用一个 hit 变量。
- errorCounts 按多标签计数，一条失败样本可贡献多个类型；uniqueFailures 计唯一失败样本；primaryErrorCounts 每条失败只计一次。
- uniqueFailures=0，errorTagTotal=0，primaryError 合计=0。
- Forbidden 样本级 0.0% (0/38)；记录级 0.0% (0/43)。

## 错误分类统计

| 错误类型 | 多标签计数 | 作为 primaryError | development 多标签 | holdout 多标签 |
| --- | ---: | ---: | ---: | ---: |
| MISS | 0 | 0 | 0 | 0 |
| RANKING | 0 | 0 | 0 | 0 |
| FALSE_POSITIVE | 0 | 0 | 0 | 0 |
| EMPTY_ERROR | 0 | 0 | 0 | 0 |
| LIFECYCLE_ERROR | 0 | 0 | 0 | 0 |
| ID_ERROR | 0 | 0 | 0 | 0 |
| TYPE_ERROR | 0 | 0 | 0 | 0 |
| STATE_ERROR | 0 | 0 | 0 | 0 |

## 与上一版本差异

与上一份 reports/memory-evaluation-report.json 对比

| 指标 | 上次 | 本次 | Δ |
| --- | ---: | ---: | ---: |
| recallAt1 | 0.573 | 1.000 | +0.427 |
| recallAt3 | 0.670 | 1.000 | +0.330 |
| mrr | 0.620 | 1.000 | +0.380 |
| forbiddenRecallRate | 0.105 | 0.000 | -0.105 |
| forbiddenRecordRecallRate | 0.093 | 0.000 | -0.093 |
| memoryIdConsistency | 1.000 | 1.000 | +0.000 |
| categoryAccuracy | 1.000 | 1.000 | +0.000 |
| stateAccuracy | 0.800 | 1.000 | +0.200 |
| emptyResultAccuracy.overall | 0.714 | 1.000 | +0.286 |

## 失败样本

无失败样本。

## 已知限制与未覆盖场景

- 当前检索是规则+词典，开放域转述（饮料/提神/黑咖啡）可能漏召回。
- TASK 过期依赖 memoryStatus/validUntil，不会从「周三」自动推算过期。
- EPISODIC 没有的人物/时间/地点不得编造。
- 规则 score 只用于排序，不是校准概率。
- 未覆盖：多轮对话指代（「它呢」）
- 未覆盖：语音噪声与 ASR 错词
- 未覆盖：跨用户记忆隔离
- 未覆盖：提醒触发与日历写入

