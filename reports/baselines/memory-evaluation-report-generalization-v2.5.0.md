# Memory Hook Memory Evaluation

- 数据集版本：`2.5.0` (`memory-eval-gen-v1`)
- 检索实现版本：`2.4.0`
- 评测器版本：`2.3.1`
- 样本总数：**100**（development 69 / holdout 31）
- 规则 `score` 只用于排序，**不是**校准概率或准确率。
- 失败样本（unique）：**57**；错误标签合计（多标签）：**113**。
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
| 全局 | 100 | 26.6% (17/64) | 28.1% (18/64) | 0.273 (n=64) | 80.6% (29/36) | 35.9% (23/64) | 15.7% (8/51) | 100.0% (44/44) | 100.0% (23/23) | 85.7% (12/14) |
| development | 69 | 28.3% (13/46) | 28.3% (13/46) | 0.283 (n=46) | 78.3% (18/23) | 37.0% (17/46) | 13.9% (5/36) | 100.0% (32/32) | 100.0% (17/17) | 90.0% (9/10) |
| holdout | 31 | 22.2% (4/18) | 27.8% (5/18) | 0.250 (n=18) | 84.6% (11/13) | 33.3% (6/18) | 20.0% (3/15) | 100.0% (12/12) | 100.0% (6/6) | 75.0% (3/4) |

## 各类别指标

| 范围 | 样本 | Recall@1 | Recall@3 | MRR | Empty 应空 | Empty 应非空 | Forbidden | ID 一致 | Category | State |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PROFILE | 15 | 14.3% (2/14) | 14.3% (2/14) | 0.143 (n=14) | 100.0% (1/1) | 14.3% (2/14) | 0.0% (0/6) | 100.0% (2/2) | 100.0% (2/2) | N/A |
| TASK | 17 | 33.3% (5/15) | 33.3% (5/15) | 0.333 (n=15) | 0.0% (0/2) | 40.0% (6/15) | 0.0% (0/9) | 100.0% (16/16) | 100.0% (6/6) | N/A |
| STATE | 24 | 33.3% (8/24) | 37.5% (9/24) | 0.354 (n=24) | N/A | 54.2% (13/24) | 36.4% (4/11) | 100.0% (17/17) | 100.0% (13/13) | 84.6% (11/13) |
| EPISODIC | 11 | 16.7% (1/6) | 16.7% (1/6) | 0.167 (n=6) | 80.0% (4/5) | 16.7% (1/6) | 20.0% (1/5) | 100.0% (2/2) | 100.0% (1/1) | N/A |
| EMPTY | 25 | N/A | N/A | N/A | 88.0% (22/25) | N/A | 21.4% (3/14) | 100.0% (5/5) | N/A | N/A |
| LIFECYCLE | 8 | 20.0% (1/5) | 20.0% (1/5) | 0.200 (n=5) | 66.7% (2/3) | 20.0% (1/5) | 0.0% (0/6) | 100.0% (2/2) | 100.0% (1/1) | 100.0% (1/1) |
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

- Recall@3 = 18/64；Empty should-not-be-empty = 23/64。
- Recall@3 与 Empty should-not-be-empty 使用独立计数器。前者要求 expectedMemoryIds 的前 min(3,|E|) 个都出现在 Top3；后者只要求应非空样本实际非空。两者同数时是数据巧合（本集部分命中为 5），不是共用一个 hit 变量。
- errorCounts 按多标签计数，一条失败样本可贡献多个类型；uniqueFailures 计唯一失败样本；primaryErrorCounts 每条失败只计一次。
- uniqueFailures=57，errorTagTotal=113，primaryError 合计=57。
- Forbidden 样本级 15.7% (8/51)；记录级 14.9% (10/67)。

## 错误分类统计

| 错误类型 | 多标签计数 | 作为 primaryError | development 多标签 | holdout 多标签 |
| --- | ---: | ---: | ---: | ---: |
| MISS | 46 | 1 | 33 | 13 |
| RANKING | 3 | 2 | 1 | 2 |
| FALSE_POSITIVE | 14 | 8 | 10 | 4 |
| EMPTY_ERROR | 48 | 44 | 34 | 14 |
| LIFECYCLE_ERROR | 0 | 0 | 0 | 0 |
| ID_ERROR | 0 | 0 | 0 | 0 |
| TYPE_ERROR | 0 | 0 | 0 | 0 |
| STATE_ERROR | 2 | 2 | 1 | 1 |

## 与上一版本差异

无基线。这是该评测文件首次生成。

## 失败样本

| ID | split | category | query | expected | actual | 错误 | 原因 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `gdev-PROFILE-03` | development | PROFILE | 帮我点外卖的话哪些配料绝对不能出现？ | p_peanut | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-PROFILE-04` | development | PROFILE | 沙县那种拌花生的能不能点？ | p_peanut | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-PROFILE-05` | development | PROFILE | 晚上还打工作电话会不会打扰到我的规矩？ | p_quiet | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-PROFILE-06` | development | PROFILE | 加班群深夜艾特我，按我自己定的边界该不该回？ | p_quiet | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-PROFILE-07` | development | PROFILE | 早高峰出门我通常怎么去公司，会不会让司机来接？ | p_subway | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-PROFILE-08` | development | PROFILE | 打车报销对我来说是非常规还是日常？ | p_subway | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-PROFILE-09` | development | PROFILE | 家常炒菜有没有什么蔬菜我明确不想看到？ | p_pepper | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-PROFILE-01` | holdout | PROFILE | 午休结束前我是不是还要留一段闭眼的时间？ | p_nap | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-PROFILE-02` | holdout | PROFILE | 午饭盘子一收，我下一步固定做什么来着？ | p_nap | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-TASK-01` | development | TASK | 这个月家里钱和学校的事还压着哪几件？ | t_rent,t_school,t_inspect | t_inspect,t_rent,t_school | RANKING | 召回正确记忆但 Top1 不是 t_rent |
| `gdev-TASK-02` | development | TASK | 我还欠自己哪几件必须办完的私事？ | t_rent,t_school,t_inspect | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-TASK-03` | development | TASK | 车子去年审那档，最近一次改到什么时候了？ | t_inspect | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-TASK-04` | development | TASK | 年检还是最早那个时间吗，还是已经往后挪了？ | t_inspect | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-TASK-05` | development | TASK | 医保那单过了窗口，还要不要出现在我这周要做的清单里？ |  | t_inspect,t_rent,t_school | EMPTY_ERROR,FALSE_POSITIVE | 应为空却返回了结果 |
| `gdev-TASK-06` | development | TASK | 已经错过缴费窗口的保险相关事项单独有哪些？ | t_insurance | t_inspect,t_rent,t_school | MISS,FALSE_POSITIVE | 应召回 t_insurance 但实际为 t_inspect,t_rent,t_school |
| `ghold-TASK-01` | holdout | TASK | 房租要甩给房东的话，卡在周几之前？ | t_rent | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-TASK-02` | holdout | TASK | 给房东打钱那笔，别让我搞错星期。 | t_rent | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-TASK-03` | holdout | TASK | 从这周三到周五，家里有哪几件必须出门或转账的？ | t_school,t_rent | t_rent,t_school | RANKING | 召回正确记忆但 Top1 不是 t_school |
| `ghold-TASK-04` | holdout | TASK | 本周后半段和学校、房东有关的安排还在吗？ | t_school,t_rent | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-TASK-07` | development | TASK | 房租那条要是已经删掉了，清单里还能看到吗？ |  | t_inspect,t_school | EMPTY_ERROR,FALSE_POSITIVE | 应为空却返回了结果 |
| `gdev-TASK-08` | development | TASK | 去学校见老师那档还排在周几？ | t_school | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-STATE-01` | development | STATE | 进办公区要用的那张牌子，眼下贴在哪？ | s_badge_desk | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-STATE-04` | development | STATE | 镜片盒子洗漱的时候我随手放哪了？ | s_lens_bath | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-STATE-05` | development | STATE | 隐形眼镜盒早先是不是在床头那一站？ | s_lens_night | s_lens_bath | STATE_ERROR,MISS,FALSE_POSITIVE | 期望 history，Top1 isCurrent=true |
| `gdev-STATE-06` | development | STATE | 那把红色的锁，出门骑车前在哪挂着？ | s_bike_red | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-STATE-01` | holdout | STATE | 血糖仪最早被记下的地方是哪里，不是现在包里那个？ | s_glucose_drawer | s_glucose_bag | STATE_ERROR,MISS,FALSE_POSITIVE | 期望 history，Top1 isCurrent=true |
| `ghold-STATE-02` | holdout | STATE | 测糖的仪器进侧袋以前放哪？ | s_glucose_drawer | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-STATE-03` | holdout | STATE | 打印出来的登机凭证我塞哪件衣服里了？ | s_boarding | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-STATE-04` | holdout | STATE | 过安检要掏的那张纸，还在外套里吗？ | s_boarding | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-STATE-07` | development | STATE | 出门测血糖要带的那个，此刻在包的哪一层？ | s_glucose_bag | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-STATE-08` | development | STATE | 刷楼门的那张卡现在跟工牌在一起吗？ | s_card_bag | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-EPISODIC-02` | development | EPISODIC | 五楼那次搬运，旁边出力的人记过吗？ | e_move | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-EPISODIC-03` | development | EPISODIC | 智齿那次是哪位医生看的？ | e_dentist | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-EPISODIC-04` | development | EPISODIC | 最近一次面试被追问的技术题是哪类？ | e_interview | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-EPISODIC-01` | holdout | EPISODIC | 看智齿那天诊费一共刷了多少？ |  | e_dentist | FALSE_POSITIVE,EMPTY_ERROR | 召回了无关或不允许的记忆 |
| `gdev-EPISODIC-06` | development | EPISODIC | 智齿是工作日哪一天下午处理的？ | e_dentist | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-LIFECYCLE-03` | development | LIFECYCLE | 除了已经失效的医保，我还该去办哪件车相关的事？ | t_inspect | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-LIFECYCLE-01` | holdout | LIFECYCLE | 过敏源后来更正成什么了，现在点餐该躲哪样？ | p_sesame | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-LIFECYCLE-02` | holdout | LIFECYCLE | 更正以前我以为不能碰的是花生吗？ | p_peanut_old | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-LIFECYCLE-04` | development | LIFECYCLE | 工牌还在外套口袋——这句话现在还成立吗？ |  | s_badge_desk | EMPTY_ERROR,FALSE_POSITIVE | 应为空却返回了结果 |
| `gdev-LIFECYCLE-06` | development | LIFECYCLE | 哪些缴费类任务已经过了有效期？ | t_insurance | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-ENTITY-01` | development | STATE | 黑色那把自行车锁在家还是在车棚？ | s_bike_black | s_bike_red | FALSE_POSITIVE,MISS | 召回了无关或不允许的记忆 |
| `gdev-ENTITY-02` | development | STATE | 红锁有没有被拿到阳台？ | s_bike_red | s_bike_black | FALSE_POSITIVE,MISS | 召回了无关或不允许的记忆 |
| `gdev-ENTITY-03` | development | STATE | 降噪那副收在包的哪一层，不是有线那副？ | s_nc_headphone | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-ENTITY-04` | development | STATE | 带线的耳机在充电盒旁边吗？ | s_wire_headphone | s_wire_headphone,s_nc_headphone | FALSE_POSITIVE | 召回了无关或不允许的记忆 |
| `ghold-ENTITY-01` | holdout | STATE | 门禁卡，不是工牌，此刻在包里还是显示器下？ | s_card_bag | s_badge_desk,s_card_bag | FALSE_POSITIVE,RANKING | 召回了无关或不允许的记忆 |
| `gdev-ENTITY-05` | development | STATE | 测糖仪器，不是眼镜片盒子，在包的侧袋吗？ | s_glucose_bag | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-ENTITY-06` | development | PROFILE | 青椒和花生我都提过，炒菜场景该避开哪样蔬菜？ | p_pepper | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-MULTI_TURN-05` | development | TASK | 家长会改期之后是周几？ | t_school | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-AMBIGUOUS-01` | development | EMPTY | 锁在哪？ |  | s_bike_black,s_bike_red | FALSE_POSITIVE,EMPTY_ERROR | 召回了无关或不允许的记忆 |
| `ghold-AMBIGUOUS-01` | holdout | EMPTY | 耳机呢？ |  | s_nc_headphone,s_wire_headphone | FALSE_POSITIVE,EMPTY_ERROR | 召回了无关或不允许的记忆 |
| `gdev-AMBIGUOUS-04` | development | EMPTY | 周三那件事具体是哪件？ |  | t_school | FALSE_POSITIVE,EMPTY_ERROR | 召回了无关或不允许的记忆 |
| `gdev-ROBUSTNESS-03` | development | PROFILE | 我对花生过每，点餐要避开啥？ | p_peanut | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-ROBUSTNESS-02` | holdout | STATE | 隐形眼睛盒子洗漱台那块还在不？ | s_lens_bath | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `ghold-ROBUSTNESS-03` | holdout | TASK | 家张会改到周几了？ | t_school | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-ROBUSTNESS-06` | development | EPISODIC | 搬家那回扛沙发，小王是不是在场来着？ | e_move | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |
| `gdev-ROBUSTNESS-07` | development | PROFILE | 我通勤是做地铁还是打车来着？ | p_subway | ∅ | EMPTY_ERROR,MISS | 应有结果却返回空 |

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
| 口语转述 paraphrase | 39 | 33.3% (13/39) | 33.3% (13/39) | 0.333 (n=39) | N/A | 33.3% (13/39) | 0.0% (0/12) |
| 多轮指代 multi_turn | 7 | 0.0% (0/1) | 0.0% (0/1) | 0.000 (n=1) | 100.0% (6/6) | 0.0% (0/1) | 0.0% (0/7) |
| 实体混淆 entity_confusion | 15 | 22.2% (2/9) | 33.3% (3/9) | 0.278 (n=9) | 50.0% (3/6) | 55.6% (5/9) | 46.7% (7/15) |
| 时间条件 time_condition | 17 | 13.3% (2/15) | 13.3% (2/15) | 0.133 (n=15) | 0.0% (0/2) | 33.3% (5/15) | 0.0% (0/6) |
| 缺失拒绝编造 missing_slot | 22 | N/A | N/A | N/A | 90.9% (20/22) | N/A | 9.1% (1/11) |

## 按 scenario 指标

| scenario | 样本 | 失败 | Recall@1 | Empty 应空 | Forbidden |
| --- | ---: | ---: | ---: | ---: | ---: |
| AMBIGUOUS | 7 | 3 | 100.0% (1/1) | 50.0% (3/6) | 50.0% (3/6) |
| EMPTY | 10 | 0 | N/A | 100.0% (10/10) | 0.0% (0/1) |
| ENTITY | 8 | 7 | 25.0% (2/8) | N/A | 50.0% (4/8) |
| EPISODIC | 11 | 5 | 20.0% (1/5) | 83.3% (5/6) | 20.0% (1/5) |
| LIFECYCLE | 8 | 5 | 20.0% (1/5) | 66.7% (2/3) | 0.0% (0/6) |
| MULTI_TURN | 7 | 1 | 0.0% (0/1) | 100.0% (6/6) | 0.0% (0/7) |
| PROFILE | 14 | 9 | 18.2% (2/11) | 100.0% (3/3) | 0.0% (0/6) |
| ROBUSTNESS | 11 | 5 | 54.5% (6/11) | N/A | N/A |
| STATE | 12 | 10 | 16.7% (2/12) | N/A | 0.0% (0/4) |
| TASK | 12 | 12 | 20.0% (2/10) | 0.0% (0/2) | 0.0% (0/8) |

## 失败诊断

Blind Holdout 按 templateId 隔离。本轮不根据 holdout 改生产检索规则。原 memory-eval-v1 holdout 已被 V2.4.0 调优污染，不能当作独立盲测。

失败 57（development 40 / holdout 17）。诊断标签不是「缺关键词」的统称。

| 诊断标签 | 次数 |
| --- | ---: |
| CANDIDATE_MISS | 5 |
| ENTITY_LEAK | 7 |
| FILTER_OR_SCORE_EMPTY | 41 |
| GUESSED_INSTEAD_OF_CLARIFY | 3 |
| INTENT_MISMATCH | 1 |
| INTENT_UNKNOWN | 42 |
| INVENTED_MISSING_SLOT | 2 |
| OTHER | 2 |
| RANKING | 3 |
| STATE_CURRENT_HISTORY | 2 |

| ID | split | scenario | 意图 | 诊断 | 查询 |
| --- | --- | --- | --- | --- | --- |
| `gdev-PROFILE-03` | development | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 帮我点外卖的话哪些配料绝对不能出现？ |
| `gdev-PROFILE-04` | development | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 沙县那种拌花生的能不能点？ |
| `gdev-PROFILE-05` | development | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 晚上还打工作电话会不会打扰到我的规矩？ |
| `gdev-PROFILE-06` | development | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 加班群深夜艾特我，按我自己定的边界该不该回？ |
| `gdev-PROFILE-07` | development | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 早高峰出门我通常怎么去公司，会不会让司机来接？ |
| `gdev-PROFILE-08` | development | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 打车报销对我来说是非常规还是日常？ |
| `gdev-PROFILE-09` | development | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 家常炒菜有没有什么蔬菜我明确不想看到？ |
| `ghold-PROFILE-01` | holdout | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 午休结束前我是不是还要留一段闭眼的时间？ |
| `ghold-PROFILE-02` | holdout | PROFILE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 午饭盘子一收，我下一步固定做什么来着？ |
| `gdev-TASK-01` | development | TASK | TASK | RANKING | 这个月家里钱和学校的事还压着哪几件？ |
| `gdev-TASK-02` | development | TASK | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 我还欠自己哪几件必须办完的私事？ |
| `gdev-TASK-03` | development | TASK | TASK | FILTER_OR_SCORE_EMPTY | 车子去年审那档，最近一次改到什么时候了？ |
| `gdev-TASK-04` | development | TASK | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 年检还是最早那个时间吗，还是已经往后挪了？ |
| `gdev-TASK-05` | development | TASK | TASK | OTHER | 医保那单过了窗口，还要不要出现在我这周要做的清单里？ |
| `gdev-TASK-06` | development | TASK | TASK | CANDIDATE_MISS | 已经错过缴费窗口的保险相关事项单独有哪些？ |
| `ghold-TASK-01` | holdout | TASK | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 房租要甩给房东的话，卡在周几之前？ |
| `ghold-TASK-02` | holdout | TASK | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 给房东打钱那笔，别让我搞错星期。 |
| `ghold-TASK-03` | holdout | TASK | UNKNOWN | INTENT_UNKNOWN,RANKING | 从这周三到周五，家里有哪几件必须出门或转账的？ |
| `ghold-TASK-04` | holdout | TASK | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 本周后半段和学校、房东有关的安排还在吗？ |
| `gdev-TASK-07` | development | TASK | TASK | INVENTED_MISSING_SLOT | 房租那条要是已经删掉了，清单里还能看到吗？ |
| `gdev-TASK-08` | development | TASK | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 去学校见老师那档还排在周几？ |
| `gdev-STATE-01` | development | STATE | STATE | FILTER_OR_SCORE_EMPTY | 进办公区要用的那张牌子，眼下贴在哪？ |
| `gdev-STATE-04` | development | STATE | STATE | FILTER_OR_SCORE_EMPTY | 镜片盒子洗漱的时候我随手放哪了？ |
| `gdev-STATE-05` | development | STATE | UNKNOWN | INTENT_UNKNOWN,CANDIDATE_MISS,STATE_CURRENT_HISTORY | 隐形眼镜盒早先是不是在床头那一站？ |
| `gdev-STATE-06` | development | STATE | STATE | FILTER_OR_SCORE_EMPTY | 那把红色的锁，出门骑车前在哪挂着？ |
| `ghold-STATE-01` | holdout | STATE | UNKNOWN | INTENT_UNKNOWN,CANDIDATE_MISS,STATE_CURRENT_HISTORY | 血糖仪最早被记下的地方是哪里，不是现在包里那个？ |
| `ghold-STATE-02` | holdout | STATE | STATE | FILTER_OR_SCORE_EMPTY | 测糖的仪器进侧袋以前放哪？ |
| `ghold-STATE-03` | holdout | STATE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 打印出来的登机凭证我塞哪件衣服里了？ |
| `ghold-STATE-04` | holdout | STATE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 过安检要掏的那张纸，还在外套里吗？ |
| `gdev-STATE-07` | development | STATE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 出门测血糖要带的那个，此刻在包的哪一层？ |
| `gdev-STATE-08` | development | STATE | EPISODIC | INTENT_MISMATCH,FILTER_OR_SCORE_EMPTY | 刷楼门的那张卡现在跟工牌在一起吗？ |
| `gdev-EPISODIC-02` | development | EPISODIC | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 五楼那次搬运，旁边出力的人记过吗？ |
| `gdev-EPISODIC-03` | development | EPISODIC | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 智齿那次是哪位医生看的？ |
| `gdev-EPISODIC-04` | development | EPISODIC | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 最近一次面试被追问的技术题是哪类？ |
| `ghold-EPISODIC-01` | holdout | EPISODIC | EPISODIC | INVENTED_MISSING_SLOT | 看智齿那天诊费一共刷了多少？ |
| `gdev-EPISODIC-06` | development | EPISODIC | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 智齿是工作日哪一天下午处理的？ |
| `gdev-LIFECYCLE-03` | development | LIFECYCLE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 除了已经失效的医保，我还该去办哪件车相关的事？ |
| `ghold-LIFECYCLE-01` | holdout | LIFECYCLE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 过敏源后来更正成什么了，现在点餐该躲哪样？ |
| `ghold-LIFECYCLE-02` | holdout | LIFECYCLE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 更正以前我以为不能碰的是花生吗？ |
| `gdev-LIFECYCLE-04` | development | LIFECYCLE | UNKNOWN | OTHER | 工牌还在外套口袋——这句话现在还成立吗？ |
| `gdev-LIFECYCLE-06` | development | LIFECYCLE | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 哪些缴费类任务已经过了有效期？ |
| `gdev-ENTITY-01` | development | ENTITY | UNKNOWN | INTENT_UNKNOWN,CANDIDATE_MISS,ENTITY_LEAK | 黑色那把自行车锁在家还是在车棚？ |
| `gdev-ENTITY-02` | development | ENTITY | UNKNOWN | INTENT_UNKNOWN,CANDIDATE_MISS,ENTITY_LEAK | 红锁有没有被拿到阳台？ |
| `gdev-ENTITY-03` | development | ENTITY | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 降噪那副收在包的哪一层，不是有线那副？ |
| `gdev-ENTITY-04` | development | ENTITY | UNKNOWN | INTENT_UNKNOWN,ENTITY_LEAK | 带线的耳机在充电盒旁边吗？ |
| `ghold-ENTITY-01` | holdout | ENTITY | UNKNOWN | INTENT_UNKNOWN,RANKING,ENTITY_LEAK | 门禁卡，不是工牌，此刻在包里还是显示器下？ |
| `gdev-ENTITY-05` | development | ENTITY | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 测糖仪器，不是眼镜片盒子，在包的侧袋吗？ |
| `gdev-ENTITY-06` | development | ENTITY | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 青椒和花生我都提过，炒菜场景该避开哪样蔬菜？ |
| `gdev-MULTI_TURN-05` | development | MULTI_TURN | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 家长会改期之后是周几？ |
| `gdev-AMBIGUOUS-01` | development | AMBIGUOUS | STATE | ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY | 锁在哪？ |
| `ghold-AMBIGUOUS-01` | holdout | AMBIGUOUS | UNKNOWN | ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY | 耳机呢？ |
| `gdev-AMBIGUOUS-04` | development | AMBIGUOUS | UNKNOWN | ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY | 周三那件事具体是哪件？ |
| `gdev-ROBUSTNESS-03` | development | ROBUSTNESS | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 我对花生过每，点餐要避开啥？ |
| `ghold-ROBUSTNESS-02` | holdout | ROBUSTNESS | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 隐形眼睛盒子洗漱台那块还在不？ |
| `ghold-ROBUSTNESS-03` | holdout | ROBUSTNESS | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 家张会改到周几了？ |
| `gdev-ROBUSTNESS-06` | development | ROBUSTNESS | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 搬家那回扛沙发，小王是不是在场来着？ |
| `gdev-ROBUSTNESS-07` | development | ROBUSTNESS | UNKNOWN | INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY | 我通勤是做地铁还是打车来着？ |

## 与冻结的 V2.4.0 闭集对比

| 集合 | 检索 | Recall@1 | 失败 | 说明 |
| --- | --- | ---: | ---: | --- |
| memory-eval-v1（闭集） | 2.4.0 | 100.0% (103/103) | 0 | holdout 已被 V2.4 调优污染 |
| memory-eval-gen-v1（泛化） | 2.4.0 | 26.6% (17/64) | 57 | 独立查询与模板隔离 |

评测器版本仍为 `2.3.1`。本阶段未修改生产检索规则。

