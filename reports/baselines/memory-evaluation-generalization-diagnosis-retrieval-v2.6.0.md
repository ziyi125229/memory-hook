# 泛化失败诊断

检索版本：`2.6.0`；评测器：`2.3.1`。

Blind Holdout 按 templateId 隔离。本轮不根据 holdout 改生产检索规则。原 memory-eval-v1 holdout 已被 V2.4.0 调优污染，不能当作独立盲测。

## 摘要

- 样本 100（development 69 / holdout 31）
- 失败 15（dev 6 / holdout 9）
- Recall@1 84.4%
- holdout Recall@1 66.7%

## 诊断标签

- **CANDIDATE_MISS** × 2
- **ENTITY_LEAK** × 2
- **FILTER_OR_SCORE_EMPTY** × 6
- **GUESSED_INSTEAD_OF_CLARIFY** × 1
- **INTENT_UNKNOWN** × 5
- **RANKING** × 6
- **STATE_CURRENT_HISTORY** × 1

## 逐条

### `gdev-PROFILE-09` (development / PROFILE / paraphrase)

- 查询：家常炒菜有没有什么蔬菜我明确不想看到？
- 期望：p_pepper；动作 retrieve
- 实际：p_peanut,p_pepper
- 分类意图：PROFILE
- 评测错误：RANKING
- 诊断：RANKING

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
- 实际：t_inspect
- 分类意图：UNKNOWN
- 评测错误：TYPE_ERROR,MISS,FALSE_POSITIVE
- 诊断：INTENT_UNKNOWN,CANDIDATE_MISS

### `gdev-TASK-01` (development / TASK / paraphrase)

- 查询：这个月家里钱和学校的事还压着哪几件？
- 期望：t_rent,t_school,t_inspect；动作 retrieve
- 实际：t_school,t_inspect,t_rent
- 分类意图：TASK
- 评测错误：RANKING
- 诊断：RANKING

### `gdev-TASK-02` (development / TASK / paraphrase)

- 查询：我还欠自己哪几件必须办完的私事？
- 期望：t_rent,t_school,t_inspect；动作 retrieve
- 实际：t_inspect,t_rent,t_school
- 分类意图：TASK
- 评测错误：RANKING
- 诊断：RANKING

### `ghold-TASK-03` (holdout / TASK / time_condition)

- 查询：从这周三到周五，家里有哪几件必须出门或转账的？
- 期望：t_school,t_rent；动作 retrieve
- 实际：t_rent,t_school
- 分类意图：TASK
- 评测错误：RANKING
- 诊断：RANKING

### `ghold-TASK-04` (holdout / TASK / time_condition)

- 查询：本周后半段和学校、房东有关的安排还在吗？
- 期望：t_school,t_rent；动作 retrieve
- 实际：t_rent,t_school
- 分类意图：UNKNOWN
- 评测错误：RANKING
- 诊断：INTENT_UNKNOWN,RANKING

### `gdev-STATE-01` (development / STATE / paraphrase)

- 查询：进办公区要用的那张牌子，眼下贴在哪？
- 期望：s_badge_desk；动作 retrieve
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

### `ghold-STATE-04` (holdout / STATE / paraphrase)

- 查询：过安检要掏的那张纸，还在外套里吗？
- 期望：s_boarding；动作 retrieve
- 实际：∅
- 分类意图：UNKNOWN
- 评测错误：EMPTY_ERROR,MISS
- 诊断：INTENT_UNKNOWN,FILTER_OR_SCORE_EMPTY

### `gdev-LIFECYCLE-03` (development / LIFECYCLE / time_condition)

- 查询：除了已经失效的医保，我还该去办哪件车相关的事？
- 期望：t_inspect；动作 retrieve
- 实际：∅
- 分类意图：TASK
- 评测错误：EMPTY_ERROR,MISS
- 诊断：FILTER_OR_SCORE_EMPTY

### `gdev-ENTITY-06` (development / ENTITY / entity_confusion)

- 查询：青椒和花生我都提过，炒菜场景该避开哪样蔬菜？
- 期望：p_pepper；动作 retrieve
- 实际：p_peanut,p_pepper
- 分类意图：PROFILE
- 评测错误：FALSE_POSITIVE,RANKING
- 诊断：RANKING,ENTITY_LEAK

### `ghold-AMBIGUOUS-01` (holdout / AMBIGUOUS / entity_confusion)

- 查询：耳机呢？
- 期望：∅；动作 clarify
- 实际：s_nc_headphone,s_wire_headphone
- 分类意图：UNKNOWN
- 评测错误：FALSE_POSITIVE,EMPTY_ERROR
- 诊断：ENTITY_LEAK,GUESSED_INSTEAD_OF_CLARIFY

### `ghold-ROBUSTNESS-03` (holdout / ROBUSTNESS / paraphrase)

- 查询：家张会改到周几了？
- 期望：t_school；动作 retrieve
- 实际：∅
- 分类意图：TASK
- 评测错误：EMPTY_ERROR,MISS
- 诊断：FILTER_OR_SCORE_EMPTY

## 边界说明

- 闭集 100% 不能外推。原 holdout 已污染，见 `reports/v2.4.0-holdout-contamination.md`。
- 本轮只出诊断，不根据 holdout 改 `js/memory-retrieval.js`。

