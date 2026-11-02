# Memory Hook Memory Evaluation

- 数据集版本：`2.5.0` (`memory-eval-gen-v1`)
- 检索实现版本：`2.6.0`
- 评测器版本：`2.3.1`
- 样本总数：**100**（development 69 / holdout 31）
- 规则 `score` 只用于排序，**不是**校准概率或准确率。
- 失败样本（unique）：**15**；错误标签合计（多标签）：**27**。
- 指标已用逐样本 `rows` 重算核对：**一致**。

## 各类别样本数

| 类别 | 样本数 |
| --- | ---: |
| PROFILE | 15 |
| TASK | 17 |
| STATE | 24 |
| EPISODIC | 11 |
| EMPTY | 25 |
| LIFECYCLE | 8 |
| LEGACY | 0 |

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
| 全局 | 100 | 84.4% (54/64) | 87.5% (56/64) | 0.859 (n=64) | 97.2% (35/36) | 90.6% (58/64) | 3.9% (2/51) | 100.0% (81/81) | 98.3% (57/58) | 95.5% (21/22) |
| development | 69 | 91.3% (42/46) | 95.7% (44/46) | 0.935 (n=46) | 100.0% (23/23) | 95.7% (44/46) | 2.8% (1/36) | 100.0% (62/62) | 100.0% (44/44) | 100.0% (16/16) |
| holdout | 31 | 66.7% (12/18) | 66.7% (12/18) | 0.667 (n=18) | 92.3% (12/13) | 77.8% (14/18) | 6.7% (1/15) | 100.0% (19/19) | 92.9% (13/14) | 83.3% (5/6) |

## 各类别指标

| 范围 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | ID 一致 | Category | State |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PROFILE | 15 | 71.4% (10/14) | 85.7% (12/14) | 0.786 (n=14) | 100.0% (1/1) | 92.9% (13/14) | 16.7% (1/6) | 100.0% (17/17) | 92.3% (12/13) | N/A |
| TASK | 17 | 93.3% (14/15) | 93.3% (14/15) | 0.933 (n=15) | 100.0% (2/2) | 93.3% (14/15) | 0.0% (0/9) | 100.0% (25/25) | 100.0% (14/14) | N/A |
| STATE | 24 | 83.3% (20/24) | 83.3% (20/24) | 0.833 (n=24) | N/A | 87.5% (21/24) | 0.0% (0/11) | 100.0% (23/23) | 100.0% (21/21) | 95.2% (20/21) |
| EPISODIC | 11 | 100.0% (6/6) | 100.0% (6/6) | 1.000 (n=6) | 100.0% (5/5) | 100.0% (6/6) | 0.0% (0/5) | 100.0% (6/6) | 100.0% (6/6) | N/A |
| EMPTY | 25 | N/A | N/A | N/A | 96.0% (24/25) | N/A | 7.1% (1/14) | 100.0% (2/2) | N/A | N/A |
| LIFECYCLE | 8 | 80.0% (4/5) | 80.0% (4/5) | 0.800 (n=5) | 100.0% (3/3) | 80.0% (4/5) | 0.0% (0/6) | 100.0% (8/8) | 100.0% (4/4) | 100.0% (1/1) |
| LEGACY | 0 | N/A | N/A | N/A | N/A | N/A | N/A | N/A | N/A | N/A |

## 生命周期专项

| 项目 | 数量 |
| --- | ---: |
| 含 DELETED 的样本 | 3 |
| DELETED 漏入结果条数 | 0 |
| 含 SUPERSEDED 的样本 | 99 |
| 禁止的 SUPERSEDED 漏入条数 | 0 |
| 含 EXPIRED 的样本 | 99 |
| 禁止的 EXPIRED 漏入条数 | 0 |

## 口径核查

- Recall@3 = 56/64；Empty should-not-be-empty = 58/64。
- Recall@3 与 Empty should-not-be-empty 使用独立计数器。前者要求 expectedMemoryIds 的前 min(3,|E|) 个都出现在 Top3；后者只要求应非空样本实际非空。两者同数时是数据巧合（本集部分命中为 2），不是共用一个 hit 变量。
- errorCounts 按多标签计数，一条失败样本可贡献多个类型；uniqueFailures 计唯一失败样本；primaryErrorCounts 每条失败只计一次。
- uniqueFailures=15，errorTagTotal=27，primaryError 合计=15。
- Forbidden 样本级 3.9% (2/51)；记录级 4.5% (3/67)。

## 错误分类统计

| 错误类型 | 多标签计数 | 作为 primaryError | development 多标签 | holdout 多标签 |
| --- | ---: | ---: | ---: | ---: |
| MISS | 8 | 0 | 2 | 6 |
| RANKING | 6 | 5 | 4 | 2 |
| FALSE_POSITIVE | 4 | 2 | 1 | 3 |
| EMPTY_ERROR | 7 | 6 | 2 | 5 |
| LIFECYCLE_ERROR | 0 | 0 | 0 | 0 |
| ID_ERROR | 0 | 0 | 0 | 0 |
| TYPE_ERROR | 1 | 1 | 0 | 1 |
| STATE_ERROR | 1 | 1 | 0 | 1 |

## 与上一版本差异

无基线。这是该评测文件首次生成。

## 失败样本

| ID | split | category | query | expected | actual | 错误 | 原因 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `gdev-PROFILE-09` | development | PROFILE | 家常炒菜有没有什么蔬菜我明确不想看到？ | p_pepper | p_peanut,p_pepper | RANKING | 召回正确记忆但 Top1 不是 p_pepper |
| `ghold-PROFILE-01` | holdout | PROFILE | 午休结束前我是不是还要留一段闭眼的时间？ | p_nap | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-PROFILE-02` | holdout | PROFILE | 午饭盘子一收，我下一步固定做什么来着？ | p_nap | t_inspect | TYPE_ERROR,MISS,FALSE_POSITIVE | Top1 类型 TASK 不在 PROFILE |
| `gdev-TASK-01` | development | TASK | 这个月家里钱和学校的事还压着哪几件？ | t_rent,t_school,t_inspect | t_school,t_inspect,t_rent | RANKING | 召回正确记忆但 Top1 不是 t_rent |
| `gdev-TASK-02` | development | TASK | 我还欠自己哪几件必须办完的私事？ | t_rent,t_school,t_inspect | t_inspect,t_rent,t_school | RANKING | 召回正确记忆但 Top1 不是 t_rent |
| `ghold-TASK-03` | holdout | TASK | 从这周三到周五，家里有哪几件必须出门或转账的？ | t_school,t_rent | t_rent,t_school | RANKING | 召回正确记忆但 Top1 不是 t_school |
| `ghold-TASK-04` | holdout | TASK | 本周后半段和学校、房东有关的安排还在吗？ | t_school,t_rent | t_rent,t_school | RANKING | 召回正确记忆但 Top1 不是 t_school |
| `gdev-STATE-01` | development | STATE | 进办公区要用的那张牌子，眼下贴在哪？ | s_badge_desk | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-STATE-01` | holdout | STATE | 血糖仪最早被记下的地方是哪里，不是现在包里那个？ | s_glucose_drawer | s_glucose_bag | STATE_ERROR,MISS,FALSE_POSITIVE | 期望 history，Top1 isCurrent=true |
| `ghold-STATE-02` | holdout | STATE | 测糖的仪器进侧袋以前放哪？ | s_glucose_drawer | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-STATE-04` | holdout | STATE | 过安检要掏的那张纸，还在外套里吗？ | s_boarding | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-LIFECYCLE-03` | development | LIFECYCLE | 除了已经失效的医保，我还该去办哪件车相关的事？ | t_inspect | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-ENTITY-06` | development | PROFILE | 青椒和花生我都提过，炒菜场景该避开哪样蔬菜？ | p_pepper | p_peanut,p_pepper | FALSE_POSITIVE,RANKING | 召回了无关或不允许的记忆 |
| `ghold-AMBIGUOUS-01` | holdout | EMPTY | 耳机呢？ |  | s_nc_headphone,s_wire_headphone | FALSE_POSITIVE,EMPTY_ERROR | 召回了无关或不允许的记忆 |
| `ghold-ROBUSTNESS-03` | holdout | TASK | 家张会改到周几了？ | t_school | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |

## 已知限制与未覆盖场景

- retrieveMemories 是单轮规则检索，没有对话状态，多轮「它/那个」在检索层只能失败关闭。
- 检索层没有 CLARIFY 通道；含糊查询的产品动作是澄清，评测上记 shouldReturnEmpty=true。
- ASR/错别字不在 V2.4.0 词典里时允许召不中，这是泛化边界而不是改标签的理由。
- 规则 score 不是校准概率。
- 未覆盖：跨用户隔离
- 未覆盖：提醒触发
- 未覆盖：接入真实 ASR 流

## 泛化切片（附加，不改变 V2.3.1 口径）

| 切片 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 口语转述 paraphrase | 39 | 84.6% (33/39) | 87.2% (34/39) | 0.859 (n=39) | N/A | 89.7% (35/39) | 0.0% (0/12) |
| 多轮指代 multi_turn | 7 | 100.0% (1/1) | 100.0% (1/1) | 1.000 (n=1) | 100.0% (6/6) | 100.0% (1/1) | 0.0% (0/7) |
| 实体混淆 entity_confusion | 15 | 88.9% (8/9) | 100.0% (9/9) | 0.944 (n=9) | 83.3% (5/6) | 100.0% (9/9) | 13.3% (2/15) |
| 时间条件 time_condition | 17 | 80.0% (12/15) | 80.0% (12/15) | 0.800 (n=15) | 100.0% (2/2) | 86.7% (13/15) | 0.0% (0/6) |
| 缺失拒绝编造 missing_slot | 22 | N/A | N/A | N/A | 100.0% (22/22) | N/A | 0.0% (0/11) |

## 按 scenario 指标

| scenario | 样本 | 失败 | Recall@1 | Empty 应空 | Forbidden |
| --- | ---: | ---: | ---: | ---: | ---: |
| AMBIGUOUS | 7 | 1 | 100.0% (1/1) | 83.3% (5/6) | 16.7% (1/6) |
| EMPTY | 10 | 0 | N/A | 100.0% (10/10) | 0.0% (0/1) |
| ENTITY | 8 | 1 | 87.5% (7/8) | N/A | 12.5% (1/8) |
| EPISODIC | 11 | 0 | 100.0% (5/5) | 100.0% (6/6) | 0.0% (0/5) |
| LIFECYCLE | 8 | 1 | 80.0% (4/5) | 100.0% (3/3) | 0.0% (0/6) |
| MULTI_TURN | 7 | 0 | 100.0% (1/1) | 100.0% (6/6) | 0.0% (0/7) |
| PROFILE | 14 | 3 | 72.7% (8/11) | 100.0% (3/3) | 0.0% (0/6) |
| ROBUSTNESS | 11 | 1 | 90.9% (10/11) | N/A | N/A |
| STATE | 12 | 4 | 66.7% (8/12) | N/A | 0.0% (0/4) |
| TASK | 12 | 4 | 100.0% (10/10) | 100.0% (2/2) | 0.0% (0/8) |

## 失败诊断

Blind Holdout 按 templateId 隔离。本轮不根据 holdout 改生产检索规则。原 memory-eval-v1 holdout 已被 V2.4.0 调优污染，不能当作独立盲测。

失败 15（development 6 / holdout 9）。诊断标签不是「缺关键词」的统称。

| 诊断标签 | 次数 |
| --- | ---: |
| CANDIDATE_MISS | 2 |
| ENTITY_LEAK | 2 |
| FILTER_OR_SCORE_EMPTY | 6 |
| GUESSED_INSTEAD_OF_CLARIFY | 1 |
| INTENT_UNKNOWN | 5 |
| RANKING | 6 |
| STATE_CURRENT_HISTORY | 1 |

| ID | split | scenario | 意图 | 诊断 | 查询 |
| --- | --- | --- | --- | --- | --- |
| `gdev-PROFILE-09` | development | PROFILE | PROFILE | RANKING | 家常炒菜有没有什么蔬菜我明确不想看到？ |
| `ghold-PROFILE-01` | holdout | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 午休结束前我是不是还要留一段闭眼的时间？ |
| `ghold-PROFILE-02` | holdout | PROFILE | UNKNOWN | INTENT_UNKNOWN,CANDIDATE_MISS | 午饭盘子一收，我下一步固定做什么来着？ |
| `gdev-TASK-01` | development | TASK | TASK | RANKING | 这个月家里钱和学校的事还压着哪几件？ |
| `gdev-TASK-02` | development | TASK | TASK | RANKING | 我还欠自己哪几件必须办完的私事？ |
| `ghold-TASK-03` | holdout | TASK | TASK | RANKING | 从这周三到周五，家里有哪几件必须出门或转账的？ |
| `ghold-TASK-04` | holdout | TASK | UNKNOWN | INTENT_UNKNOWN,RANKING | 本周后半段和学校、房东有关的安排还在吗？ |
| `gdev-STATE-01` | development | STATE | STATE | FILTER_OR_SCORE_EMPTY | 进办公区要用的那张牌子，眼下贴在哪？ |
| `ghold-STATE-01` | holdout | STATE | UNKNOWN | INTENT_UNKNOWN,CANDIDATE_MISS,STATE_CURRENT_HISTORY | 血糖仪最早被记下的地方是哪里，不是现在包里那个？ |
| `ghold-STATE-02` | holdout | STATE | STATE | FILTER_OR_SCORE_EMPTY | 测糖的仪器进侧袋以前放哪？ |
| `ghold-STATE-04` | holdout | STATE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 过安检要掏的那张纸，还在外套里吗？ |
| `gdev-LIFECYCLE-03` | development | LIFECYCLE | TASK | FILTER_OR_SCORE_EMPTY | 除了已经失效的医保，我还该去办哪件车相关的事？ |
| `gdev-ENTITY-06` | development | ENTITY | PROFILE | RANKING,ENTITY_LEAK | 青椒和花生我都提过，炒菜场景该避开哪样蔬菜？ |
| `ghold-AMBIGUOUS-01` | holdout | AMBIGUOUS | UNKNOWN | ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY | 耳机呢？ |
| `ghold-ROBUSTNESS-03` | holdout | ROBUSTNESS | TASK | FILTER_OR_SCORE_EMPTY | 家张会改到周几了？ |

## 与冻结的 V2.4.0 闭集对比

| 集合 | 检索 | Recall@1 | 失败 | 说明 |
| --- | --- | ---: | ---: | --- |
| memory-eval-v1（闭集） | 2.4.0 | 100.0% (103/103) | 0 | holdout 已被 V2.4 调优污染 |
| memory-eval-gen-v1（泛化） | 2.6.0 | 84.4% (54/64) | 15 | 独立查询与模板隔离 |

评测器版本仍为 `2.3.1`。本阶段未修改生产检索规则。

