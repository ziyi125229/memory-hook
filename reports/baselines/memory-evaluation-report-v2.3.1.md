# Memory Hook Memory Evaluation

- 数据集版本：`2.3.0` (`memory-eval-v1`)
- 检索实现版本：`2.2.0`
- 评测器版本：`2.3.1`
- 样本总数：**140**（development 96 / holdout 44）
- 规则 `score` 只用于排序，**不是**校准概率或准确率。
- 失败样本（unique）：**51**；错误标签合计（多标签）：**100**。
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
| 全局 | 140 | 57.3% (59/103) | 67.0% (69/103) | 0.620 (n=103) | 83.8% (31/37) | 67.0% (69/103) | 10.5% (4/38) | 100.0% (112/112) | 100.0% (75/75) | 80.0% (28/35) |
| development | 96 | 60.6% (43/71) | 71.8% (51/71) | 0.660 (n=71) | 88.0% (22/25) | 71.8% (51/71) | 4.3% (1/23) | 100.0% (80/80) | 100.0% (54/54) | 80.0% (20/25) |
| holdout | 44 | 50.0% (16/32) | 56.3% (18/32) | 0.531 (n=32) | 75.0% (9/12) | 56.3% (18/32) | 20.0% (3/15) | 100.0% (32/32) | 100.0% (21/21) | 80.0% (8/10) |

## 各类别指标

| 范围 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | ID 一致 | Category | State |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PROFILE | 24 | 40.9% (9/22) | 40.9% (9/22) | 0.409 (n=22) | 50.0% (1/2) | 40.9% (9/22) | 9.1% (1/11) | 100.0% (11/11) | 100.0% (10/10) | N/A |
| TASK | 22 | 36.8% (7/19) | 42.1% (8/19) | 0.395 (n=19) | 66.7% (2/3) | 42.1% (8/19) | 14.3% (1/7) | 100.0% (12/12) | 100.0% (9/9) | N/A |
| STATE | 24 | 70.8% (17/24) | 95.8% (23/24) | 0.826 (n=24) | N/A | 95.8% (23/24) | N/A | 100.0% (50/50) | 100.0% (23/23) | 73.9% (17/23) |
| EPISODIC | 16 | 30.0% (3/10) | 30.0% (3/10) | 0.300 (n=10) | 50.0% (3/6) | 30.0% (3/10) | N/A | 100.0% (6/6) | 100.0% (6/6) | N/A |
| EMPTY | 20 | N/A | N/A | N/A | 100.0% (20/20) | N/A | 0.0% (0/5) | N/A | N/A | N/A |
| LIFECYCLE | 18 | 64.3% (9/14) | 85.7% (12/14) | 0.750 (n=14) | 100.0% (4/4) | 85.7% (12/14) | 7.7% (1/13) | 100.0% (18/18) | 100.0% (12/12) | 80.0% (4/5) |
| LEGACY | 16 | 100.0% (14/14) | 100.0% (14/14) | 1.000 (n=14) | 50.0% (1/2) | 100.0% (14/14) | 50.0% (1/2) | 100.0% (15/15) | 100.0% (15/15) | 100.0% (7/7) |

## 生命周期专项

| 项目 | 数量 |
| --- | ---: |
| 含 DELETED 的样本 | 8 |
| DELETED 漏入结果条数 | 0 |
| 含 SUPERSEDED 的样本 | 42 |
| 禁止的 SUPERSEDED 漏入条数 | 0 |
| 含 EXPIRED 的样本 | 11 |
| 禁止的 EXPIRED 漏入条数 | 2 |

## 口径核查

- Recall@3 = 69/103；Empty should-not-be-empty = 69/103。
- Recall@3 与 Empty should-not-be-empty 使用独立计数器。前者要求 expectedMemoryIds 的前 min(3,|E|) 个都出现在 Top3；后者只要求应非空样本实际非空。两者同数时是数据巧合（本集部分命中为 0），不是共用一个 hit 变量。
- errorCounts 按多标签计数，一条失败样本可贡献多个类型；uniqueFailures 计唯一失败样本；primaryErrorCounts 每条失败只计一次。
- uniqueFailures=51，errorTagTotal=100，primaryError 合计=51。
- Forbidden 样本级 10.5% (4/38)；记录级 9.3% (4/43)。

## 错误分类统计

| 错误类型 | 多标签计数 | 作为 primaryError | development 多标签 | holdout 多标签 |
| --- | ---: | ---: | ---: | ---: |
| MISS | 34 | 0 | 20 | 14 |
| RANKING | 10 | 3 | 8 | 2 |
| FALSE_POSITIVE | 7 | 4 | 3 | 4 |
| EMPTY_ERROR | 40 | 37 | 23 | 17 |
| LIFECYCLE_ERROR | 2 | 0 | 0 | 2 |
| ID_ERROR | 0 | 0 | 0 | 0 |
| TYPE_ERROR | 0 | 0 | 0 | 0 |
| STATE_ERROR | 7 | 7 | 5 | 2 |

## 与上一版本差异

与上一份 reports/memory-evaluation-report.json 对比

| 指标 | 上次 | 本次 | Δ |
| --- | ---: | ---: | ---: |
| recallAt1 | 0.573 | 0.573 | +0.000 |
| recallAt3 | 0.670 | 0.670 | +0.000 |
| mrr | 0.620 | 0.620 | +0.000 |
| forbiddenRecallRate | 0.105 | 0.105 | +0.000 |
| forbiddenRecordRecallRate | N/A | 0.093 | N/A |
| memoryIdConsistency | 1.000 | 1.000 | +0.000 |
| categoryAccuracy | 1.000 | 1.000 | +0.000 |
| stateAccuracy | 0.800 | 0.800 | +0.000 |
| emptyResultAccuracy.overall | 0.714 | 0.714 | +0.000 |

## 失败样本

| ID | split | category | query | expected | actual | 错误 | 原因 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `dev-PROFILE-04` | development | PROFILE | 默认给我来一杯什么？ | p_americano | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-PROFILE-05` | development | PROFILE | 开会时我倾向哪种表达？ | p_meeting_brief | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-PROFILE-08` | development | PROFILE | 这个项目叫什么？ | p_named_hook | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-PROFILE-09` | development | PROFILE | 我平时喜欢吃什么？ |  | p_americano | FALSE_POSITIVE,EMPTY_ERROR | 召回了无关或不允许的记忆 |
| `dev-PROFILE-12` | development | PROFILE | 早餐饮料我一般选什么？ | p_americano | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-PROFILE-13` | development | PROFILE | 我给自己定过什么口味吗？ | p_americano | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-PROFILE-14` | development | PROFILE | 会议纪要要写短一点还是长一点？ | p_meeting_brief | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-PROFILE-15` | development | PROFILE | 周报是写细还是写粗？ | p_report_detail | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-PROFILE-16` | development | PROFILE | 仓库里那个项目名称是？ | p_named_hook | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-PROFILE-02` | holdout | PROFILE | 提神的时候我点哪一种？ | p_americano | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-PROFILE-03` | holdout | PROFILE | 例会发言要收着点还是展开说？ | p_meeting_brief | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-PROFILE-04` | holdout | PROFILE | 同步周进展时写得密一点还是疏一点？ | p_report_detail | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-PROFILE-05` | holdout | PROFILE | 那个新工具项目取过什么名字？ | p_named_hook | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-PROFILE-08` | holdout | PROFILE | 我给茶类定过默认选择吗？ | p_green_tea | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-TASK-02` | development | TASK | 周会排在哪天？ | t_standup | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-TASK-05` | development | TASK | 这周要开的会是哪场？ | t_standup_v2 | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-TASK-08` | development | TASK | 过期任务有哪些？ | t_expired | t_active_mail,t_expired | RANKING | 召回正确记忆但 Top1 不是 t_expired |
| `dev-TASK-09` | development | TASK | 寄快递安排在哪天？ | t_active_mail | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-TASK-11` | development | TASK | 日程上还有什么要处理？ | t_call,t_standup | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-TASK-12` | development | TASK | 给客户打电话改过日期吗，现在是哪天？ | t_call | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-TASK-15` | development | TASK | 提醒过我什么会？ | t_standup_v2 | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-TASK-01` | holdout | TASK | 手头还压着哪些未完成的事？ | t_call,t_standup | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-TASK-02` | holdout | TASK | 例会挪到后面之后是星期几？ | t_standup_v2 | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-TASK-03` | holdout | TASK | 过了截止日期的事还要不要列在清单上？ | t_active_mail | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-TASK-04` | holdout | TASK | 要给客户去电是哪天来着？ | t_call | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-TASK-05` | holdout | TASK | 已经错过的交税提醒现在还算待办吗？ |  | t_expired | FALSE_POSITIVE,LIFECYCLE_ERROR,EMPTY_ERROR | 召回了无关或不允许的记忆 |
| `hold-TASK-06` | holdout | TASK | 这周邮包相关的安排是？ | t_active_mail | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-STATE-03` | development | STATE | 钥匙以前放哪？ | s_key_table | s_key_cabinet,s_key_table | STATE_ERROR,RANKING | 期望 history，Top1 isCurrent=true |
| `dev-STATE-04` | development | STATE | 钥匙原来在什么地方？ | s_key_table | s_key_cabinet,s_key_table | STATE_ERROR,RANKING | 期望 history，Top1 isCurrent=true |
| `dev-STATE-06` | development | STATE | 钥匙之前在沙发上吗，更早的位置是？ | s_key_sofa | s_key_desk,s_key_table2,s_key_sofa | STATE_ERROR,RANKING | 期望 history，Top1 isCurrent=true |
| `dev-STATE-13` | development | STATE | 钥匙之前放茶几的记录还在吗？ | s_key_table | s_key_cabinet,s_key_table | STATE_ERROR,RANKING | 期望 history，Top1 isCurrent=true |
| `hold-STATE-02` | holdout | STATE | 钥匙最开始被记下的位置是？ | s_key_table | s_key_cabinet,s_key_table | STATE_ERROR,RANKING | 期望 history，Top1 isCurrent=true |
| `hold-STATE-03` | holdout | STATE | 同一时刻写了两次，哪次算当前？ | s_key_new_same | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-STATE-08` | holdout | STATE | 钥匙在变成书桌之前的上一站是？ | s_key_table2 | s_key_desk,s_key_table2,s_key_sofa | STATE_ERROR,RANKING | 期望 history，Top1 isCurrent=true |
| `dev-EPISODIC-02` | development | EPISODIC | 例会上拍板的是哪件事？ | e_budget | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-EPISODIC-05` | development | EPISODIC | 周四吃饭是和谁？ | e_dinner | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-EPISODIC-06` | development | EPISODIC | 火锅那顿记过吗？ | e_dinner | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-EPISODIC-07` | development | EPISODIC | 预算案是在哪次会上说的？ | e_budget | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-EPISODIC-08` | development | EPISODIC | 上周聚餐的餐厅地址是？ |  | e_dinner | EMPTY_ERROR,FALSE_POSITIVE | 应为空却返回了结果 |
| `dev-EPISODIC-09` | development | EPISODIC | 同事那顿饭吃的什么？ | e_dinner | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-EPISODIC-10` | development | EPISODIC | 上次开会有没有提到招聘？ |  | e_budget | EMPTY_ERROR,FALSE_POSITIVE | 应为空却返回了结果 |
| `hold-EPISODIC-01` | holdout | EPISODIC | 那次例会到底敲定了什么议题？ | e_budget | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-EPISODIC-02` | holdout | EPISODIC | 和谁吃的火锅？ | e_dinner | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-EPISODIC-04` | holdout | EPISODIC | 聚餐花了多少钱？ |  | e_dinner | EMPTY_ERROR,FALSE_POSITIVE | 应为空却返回了结果 |
| `dev-LIFECYCLE-02` | development | LIFECYCLE | 我平时喝什么？ | p_keep_tea | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `dev-LIFECYCLE-04` | development | LIFECYCLE | 我以前喜欢喝什么咖啡？ | p_old_coffee | p_new_coffee,p_old_coffee | RANKING | 召回正确记忆但 Top1 不是 p_old_coffee |
| `dev-LIFECYCLE-06` | development | LIFECYCLE | 钥匙以前放哪？ | s_key_table | s_key_cabinet,s_key_table | STATE_ERROR,RANKING | 期望 history，Top1 isCurrent=true |
| `dev-LIFECYCLE-08` | development | LIFECYCLE | 过期任务有哪些？ | t_expired | t_active_mail,t_expired | RANKING | 召回正确记忆但 Top1 不是 t_expired |
| `hold-LIFECYCLE-03` | holdout | LIFECYCLE | 过期的交税是不是还挂在待办？ | t_active_mail | t_active_mail,t_expired | FALSE_POSITIVE,LIFECYCLE_ERROR | 召回了无关或不允许的记忆 |
| `hold-LIFECYCLE-04` | holdout | LIFECYCLE | 被删掉的周会还在清单里吗？ | t_keep_mail | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `hold-LEGACY-05` | holdout | LEGACY | 旧钥匙记录能回答耳机在哪吗？ |  | legacy_key_1 | FALSE_POSITIVE,EMPTY_ERROR | 召回了无关或不允许的记忆 |

## 已知限制与未覆盖场景

- 当前检索是规则+词典，开放域转述（饮料/提神/黑咖啡）可能漏召回。
- TASK 过期依赖 memoryStatus/validUntil，不会从「周三」自动推算过期。
- EPISODIC 没有的人物/时间/地点不得编造。
- 规则 score 只用于排序，不是校准概率。
- 未覆盖：多轮对话指代（「它呢」）
- 未覆盖：语音噪声与 ASR 错词
- 未覆盖：跨用户记忆隔离
- 未覆盖：提醒触发与日历写入

