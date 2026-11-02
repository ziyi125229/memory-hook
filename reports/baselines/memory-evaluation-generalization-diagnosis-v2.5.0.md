# V2.5 泛化失败诊断

检索版本：`2.4.0`；评测器：`2.3.1`。生产规则未改。

Blind Holdout 按 templateId 隔离。本轮不根据 holdout 改生产检索规则。原 memory-eval-v1 holdout 已被 V2.4.0 调优污染，不能当作独立盲测。

## 摘要

- 样本 100（development 69 / holdout 31）
- 失败 57（dev 40 / holdout 17）
- Recall@1 26.6%
- holdout Recall@1 22.2%

## 诊断标签

- **CANDIDATE_MISS** × 5
- **ENTITY_LEAK** × 7
- **FILTER_OR_SCORE_EMPTY** × 41
- **GUESSED_INSTEAD_OF_CLARIFY** × 3
- **INTENT_MISMATCH** × 1
- **INTENT_UNKNOWN** × 42
- **INVENTED_MISSING_SLOT** × 2
- **OTHER** × 2
- **RANKING** × 3
- **STATE_CURRENT_HISTORY** × 2

## 逐条

### `gdev-PROFILE-03` (development / PROFILE / paraphrase)

- 查询：帮我点外卖的话哪些配料绝对不能出现？
- 期望：p_peanut；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-PROFILE-04` (development / PROFILE / paraphrase)

- 查询：沙县那种拌花生的能不能点？
- 期望：p_peanut；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-PROFILE-05` (development / PROFILE / paraphrase)

- 查询：晚上还打工作电话会不会打扰到我的规矩？
- 期望：p_quiet；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-PROFILE-06` (development / PROFILE / paraphrase)

- 查询：加班群深夜艾特我，按我自己定的边界该不该回？
- 期望：p_quiet；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-PROFILE-07` (development / PROFILE / paraphrase)

- 查询：早高峰出门我通常怎么去公司，会不会让司机来接？
- 期望：p_subway；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-PROFILE-08` (development / PROFILE / paraphrase)

- 查询：打车报销对我来说是非常规还是日常？
- 期望：p_subway；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-PROFILE-09` (development / PROFILE / paraphrase)

- 查询：家常炒菜有没有什么蔬菜我明确不想看到？
- 期望：p_pepper；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-PROFILE-01` (holdout / PROFILE / paraphrase)

- 查询：午休结束前我是不是还要留一段闭眼的时间？
- 期望：p_nap；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-PROFILE-02` (holdout / PROFILE / paraphrase)

- 查询：午饭盘子一收，我下一步固定做什么来着？
- 期望：p_nap；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-TASK-01` (development / TASK / paraphrase)

- 查询：这个月家里钱和学校的事还压着哪几件？
- 期望：t_rent,t_school,t_inspect；动作 retrieve
- 实际：t_inspect,t_rent,t_school
- 分类意图：TASK
- 评测错误：RANKING
- 诊断：RANKING

### `gdev-TASK-02` (development / TASK / paraphrase)

- 查询：我还欠自己哪几件必须办完的私事？
- 期望：t_rent,t_school,t_inspect；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-TASK-03` (development / TASK / time_condition)

- 查询：车子去年审那档，最近一次改到什么时候了？
- 期望：t_inspect；动作 retrieve
- 实际：∅
- 分类意图：TASK
- 评测错误：EMPTY_ERROR,MISS
- 诊断：FILTER_OR_SCORE_EMPTY

### `gdev-TASK-04` (development / TASK / time_condition)

- 查询：年检还是最早那个时间吗，还是已经往后挪了？
- 期望：t_inspect；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-TASK-05` (development / TASK / time_condition)

- 查询：医保那单过了窗口，还要不要出现在我这周要做的清单里？
- 期望：∅；动作 empty
- 实际：t_inspect,t_rent,t_school
- 分类意图：TASK
- 评测错误：EMPTY_ERROR,FALSE_POSITIVE
- 诊断：OTHER

### `gdev-TASK-06` (development / TASK / time_condition)

- 查询：已经错过缴费窗口的保险相关事项单独有哪些？
- 期望：t_insurance；动作 retrieve
- 实际：t_inspect,t_rent,t_school
- 分类意图：TASK
- 评测错误：MISS,FALSE_POSITIVE
- 诊断：CANDIDATE_MISS

### `ghold-TASK-01` (holdout / TASK / time_condition)

- 查询：房租要甩给房东的话，卡在周几之前？
- 期望：t_rent；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-TASK-02` (holdout / TASK / time_condition)

- 查询：给房东打钱那笔，别让我搞错星期。
- 期望：t_rent；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-TASK-03` (holdout / TASK / time_condition)

- 查询：从这周三到周五，家里有哪几件必须出门或转账的？
- 期望：t_school,t_rent；动作 retrieve
- 实际：t_rent,t_school
- 分类意图：UNKNOWN
- 评测错误：RANKING
- 诊断：INTENT_UNKNOWN,RANKING

### `ghold-TASK-04` (holdout / TASK / time_condition)

- 查询：本周后半段和学校、房东有关的安排还在吗？
- 期望：t_school,t_rent；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-TASK-07` (development / TASK / missing_slot)

- 查询：房租那条要是已经删掉了，清单里还能看到吗？
- 期望：∅；动作 empty
- 实际：t_inspect,t_school
- 分类意图：TASK
- 评测错误：EMPTY_ERROR,FALSE_POSITIVE
- 诊断：INVENTED_MISSING_SLOT

### `gdev-TASK-08` (development / TASK / paraphrase)

- 查询：去学校见老师那档还排在周几？
- 期望：t_school；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-STATE-01` (development / STATE / paraphrase)

- 查询：进办公区要用的那张牌子，眼下贴在哪？
- 期望：s_badge_desk；动作 retrieve
- 实际：∅
- 分类意图：STATE
- 评测错误：EMPTY_ERROR,MISS
- 诊断：FILTER_OR_SCORE_EMPTY

### `gdev-STATE-04` (development / STATE / paraphrase)

- 查询：镜片盒子洗漱的时候我随手放哪了？
- 期望：s_lens_bath；动作 retrieve
- 实际：∅
- 分类意图：STATE
- 评测错误：EMPTY_ERROR,MISS
- 诊断：FILTER_OR_SCORE_EMPTY

### `gdev-STATE-05` (development / STATE / time_condition)

- 查询：隐形眼镜盒早先是不是在床头那一站？
- 期望：s_lens_night；动作 retrieve
- 实际：s_lens_bath
- 分类意图：UNKNOWN
- 评测错误：STATE_ERROR,MISS,FALSE_POSITIVE
- 诊断：INTENT_UNKNOWN,CANDIDATE_MISS,STATE_CURRENT_HISTORY

### `gdev-STATE-06` (development / STATE / entity_confusion)

- 查询：那把红色的锁，出门骑车前在哪挂着？
- 期望：s_bike_red；动作 retrieve
- 实际：∅
- 分类意图：STATE
- 评测错误：EMPTY_ERROR,MISS
- 诊断：FILTER_OR_SCORE_EMPTY

### `ghold-STATE-01` (holdout / STATE / time_condition)

- 查询：血糖仪最早被记下的地方是哪里，不是现在包里那个？
- 期望：s_glucose_drawer；动作 retrieve
- 实际：s_glucose_bag
- 分类意图：UNKNOWN
- 评测错误：STATE_ERROR,MISS,FALSE_POSITIVE
- 诊断：INTENT_UNKNOWN,CANDIDATE_MISS,STATE_CURRENT_HISTORY

### `ghold-STATE-02` (holdout / STATE / time_condition)

- 查询：测糖的仪器进侧袋以前放哪？
- 期望：s_glucose_drawer；动作 retrieve
- 实际：∅
- 分类意图：STATE
- 评测错误：EMPTY_ERROR,MISS
- 诊断：FILTER_OR_SCORE_EMPTY

### `ghold-STATE-03` (holdout / STATE / paraphrase)

- 查询：打印出来的登机凭证我塞哪件衣服里了？
- 期望：s_boarding；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-STATE-04` (holdout / STATE / paraphrase)

- 查询：过安检要掏的那张纸，还在外套里吗？
- 期望：s_boarding；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-STATE-07` (development / STATE / paraphrase)

- 查询：出门测血糖要带的那个，此刻在包的哪一层？
- 期望：s_glucose_bag；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-STATE-08` (development / STATE / paraphrase)

- 查询：刷楼门的那张卡现在跟工牌在一起吗？
- 期望：s_card_bag；动作 retrieve
- 实际：∅
- 分类意图：EPISODIC
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_MISMATCH,FILTER_OR_SCORE_EMPTY

### `gdev-EPISODIC-02` (development / EPISODIC / paraphrase)

- 查询：五楼那次搬运，旁边出力的人记过吗？
- 期望：e_move；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-EPISODIC-03` (development / EPISODIC / paraphrase)

- 查询：智齿那次是哪位医生看的？
- 期望：e_dentist；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-EPISODIC-04` (development / EPISODIC / paraphrase)

- 查询：最近一次面试被追问的技术题是哪类？
- 期望：e_interview；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-EPISODIC-01` (holdout / EPISODIC / missing_slot)

- 查询：看智齿那天诊费一共刷了多少？
- 期望：∅；动作 empty
- 实际：e_dentist
- 分类意图：EPISODIC
- 评测错误：FALSE_POSITIVE,EMPTY_ERROR
- 诊断：INVENTED_MISSING_SLOT

### `gdev-EPISODIC-06` (development / EPISODIC / time_condition)

- 查询：智齿是工作日哪一天下午处理的？
- 期望：e_dentist；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-LIFECYCLE-03` (development / LIFECYCLE / time_condition)

- 查询：除了已经失效的医保，我还该去办哪件车相关的事？
- 期望：t_inspect；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-LIFECYCLE-01` (holdout / LIFECYCLE / paraphrase)

- 查询：过敏源后来更正成什么了，现在点餐该躲哪样？
- 期望：p_sesame；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-LIFECYCLE-02` (holdout / LIFECYCLE / time_condition)

- 查询：更正以前我以为不能碰的是花生吗？
- 期望：p_peanut_old；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-LIFECYCLE-04` (development / LIFECYCLE / time_condition)

- 查询：工牌还在外套口袋——这句话现在还成立吗？
- 期望：∅；动作 empty
- 实际：s_badge_desk
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,FALSE_POSITIVE
- 诊断：OTHER

### `gdev-LIFECYCLE-06` (development / LIFECYCLE / time_condition)

- 查询：哪些缴费类任务已经过了有效期？
- 期望：t_insurance；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-ENTITY-01` (development / ENTITY / entity_confusion)

- 查询：黑色那把自行车锁在家还是在车棚？
- 期望：s_bike_black；动作 retrieve
- 实际：s_bike_red
- 分类意图：UNKNOWN
- 评测错误：FALSE_POSITIVE,MISS
- 诊断：INTENT_UNKNOWN,CANDIDATE_MISS,ENTITY_LEAK

### `gdev-ENTITY-02` (development / ENTITY / entity_confusion)

- 查询：红锁有没有被拿到阳台？
- 期望：s_bike_red；动作 retrieve
- 实际：s_bike_black
- 分类意图：UNKNOWN
- 评测错误：FALSE_POSITIVE,MISS
- 诊断：INTENT_UNKNOWN,CANDIDATE_MISS,ENTITY_LEAK

### `gdev-ENTITY-03` (development / ENTITY / entity_confusion)

- 查询：降噪那副收在包的哪一层，不是有线那副？
- 期望：s_nc_headphone；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-ENTITY-04` (development / ENTITY / entity_confusion)

- 查询：带线的耳机在充电盒旁边吗？
- 期望：s_wire_headphone；动作 retrieve
- 实际：s_wire_headphone,s_nc_headphone
- 分类意图：UNKNOWN
- 评测错误：FALSE_POSITIVE
- 诊断：INTENT_UNKNOWN,ENTITY_LEAK

### `ghold-ENTITY-01` (holdout / ENTITY / entity_confusion)

- 查询：门禁卡，不是工牌，此刻在包里还是显示器下？
- 期望：s_card_bag；动作 retrieve
- 实际：s_badge_desk,s_card_bag
- 分类意图：UNKNOWN
- 评测错误：FALSE_POSITIVE,RANKING
- 诊断：INTENT_UNKNOWN,RANKING,ENTITY_LEAK

### `gdev-ENTITY-05` (development / ENTITY / entity_confusion)

- 查询：测糖仪器，不是眼镜片盒子，在包的侧袋吗？
- 期望：s_glucose_bag；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-ENTITY-06` (development / ENTITY / entity_confusion)

- 查询：青椒和花生我都提过，炒菜场景该避开哪样蔬菜？
- 期望：p_pepper；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-MULTI_TURN-05` (development / MULTI_TURN / multi_turn)

- 查询：家长会改期之后是周几？
- 期望：t_school；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-AMBIGUOUS-01` (development / AMBIGUOUS / entity_confusion)

- 查询：锁在哪？
- 期望：∅；动作 clarify
- 实际：s_bike_black,s_bike_red
- 分类意图：STATE
- 评测错误：FALSE_POSITIVE,EMPTY_ERROR
- 诊断：ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY

### `ghold-AMBIGUOUS-01` (holdout / AMBIGUOUS / entity_confusion)

- 查询：耳机呢？
- 期望：∅；动作 clarify
- 实际：s_nc_headphone,s_wire_headphone
- 分类意图：UNKNOWN
- 评测错误：FALSE_POSITIVE,EMPTY_ERROR
- 诊断：ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY

### `gdev-AMBIGUOUS-04` (development / AMBIGUOUS / entity_confusion)

- 查询：周三那件事具体是哪件？
- 期望：∅；动作 clarify
- 实际：t_school
- 分类意图：UNKNOWN
- 评测错误：FALSE_POSITIVE,EMPTY_ERROR
- 诊断：ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY

### `gdev-ROBUSTNESS-03` (development / ROBUSTNESS / paraphrase)

- 查询：我对花生过每，点餐要避开啥？
- 期望：p_peanut；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-ROBUSTNESS-02` (holdout / ROBUSTNESS / paraphrase)

- 查询：隐形眼睛盒子洗漱台那块还在不？
- 期望：s_lens_bath；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `ghold-ROBUSTNESS-03` (holdout / ROBUSTNESS / paraphrase)

- 查询：家张会改到周几了？
- 期望：t_school；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-ROBUSTNESS-06` (development / ROBUSTNESS / paraphrase)

- 查询：搬家那回扛沙发，小王是不是在场来着？
- 期望：e_move；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-ROBUSTNESS-07` (development / ROBUSTNESS / paraphrase)

- 查询：我通勤是做地铁还是打车来着？
- 期望：p_subway；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

## 边界说明

- 闭集 100% 不能外推。原 holdout 已污染，见 `reports/v2.4.0-holdout-contamination.md`。
- 本轮只出诊断，不根据 holdout 改 `js/memory-retrieval.js`。

