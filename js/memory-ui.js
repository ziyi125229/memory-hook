/* V2.7 UI-only presentation. No writes to the memory store; all mutations
 * are routed through the existing page's Write Policy bridge. */
(function (root) {
  "use strict";
  const TYPES = {
    STATE: { label: "状态记忆", icon: "⌖", color: "#b58a4e" },
    PROFILE: { label: "长期偏好", icon: "♡", color: "#719779" },
    EPISODIC: { label: "经历记忆", icon: "◷", color: "#779abb" },
    TASK: { label: "任务记忆", icon: "✓", color: "#9a87b8" }
  };
  const STATUS = { ACTIVE: "当前有效", SUPERSEDED: "历史版本", EXPIRED: "已过期", DELETED: "已删除" };
  const ACTIONS = { WRITE: "新增记忆", UPDATE: "更新记忆", CLARIFY: "需要澄清", IGNORE: "无需保存", DELETE: "删除记忆" };
  const esc = v => String(v ?? "").replace(/[&<>"']/g, x => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[x]));
  const deleted = m => m.memoryStatus === "DELETED" || m.deleted === true;
  const status = m => deleted(m) ? "DELETED" : m.memoryStatus === "ACTIVE" && m.validUntil && Date.parse(m.validUntil) < Date.now() ? "EXPIRED" : STATUS[m.memoryStatus] ? m.memoryStatus : "ACTIVE";
  const typeOf = m => TYPES[m.memoryType] ? m.memoryType : "EPISODIC";
  const stamp = m => Date.parse(m.timestamp || m.updatedAt || m.createdAt) || 0;
  const time = v => {
    if (!v || isNaN(new Date(v).getTime())) return "时间未记录";
    return new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(v));
  };
  function title(m) {
    if (deleted(m)) return "已删除记忆";
    const t = typeOf(m);
    if (t === "STATE") return typeof m.object === "string" ? m.object : m.subject || "物品";
    if (t === "TASK") return m.subject && m.subject !== "user" ? m.subject : m.object || "任务";
    if (t === "PROFILE") return m.subject && m.subject !== "user" && m.subject !== m.objectValue ? m.subject : m.predicate === "named" ? "称呼" : "长期偏好";
    return m.subject && m.subject !== "user" ? m.subject : m.object || "经历";
  }
  function printable(v) {
    if (typeof v === "string") return v;
    if (v && Array.isArray(v.hierarchy)) return v.hierarchy.join(" · ");
    if (v && typeof v.raw === "string") return v.raw;
    return "";
  }
  function value(m) {
    if (deleted(m)) return "原始内容已清除";
    if (typeOf(m) === "STATE") {
      if (m.person) return (m.status === "lent" || m.event === "lend" ? "借给 " : "在 ") + m.person + (m.status === "lent" || m.event === "lend" ? "" : " 那里");
      return printable(m.location) || printable(m.objectValue) || m.content || m.originalText || "位置未记录";
    }
    if (typeOf(m) === "TASK") return m.due || printable(m.objectValue) || m.content || m.originalText || "时间未记录";
    return typeOf(m) === "PROFILE" ? printable(m.objectValue) || m.content || m.originalText || m.object || "" : m.content || m.originalText || printable(m.objectValue) || m.object || "";
  }
  function visibleRows(rows, { category = "ALL", lifecycle = "ALL", search = "", sort = "recent" } = {}) {
    const term = search.trim().toLocaleLowerCase();
    return rows.filter(m => !deleted(m) && !m.uncertain && (category === "ALL" || typeOf(m) === category) && (lifecycle === "ALL" || status(m) === lifecycle)
      && (!term || [title(m), value(m), m.content, m.originalText, ...(m.tags || [])].join(" ").toLocaleLowerCase().includes(term)))
      .sort((a, b) => sort === "old" ? stamp(a) - stamp(b) : stamp(b) - stamp(a));
  }
  // Follow only explicit supersedes links; no fuzzy matching across entities.
  function relatedVersions(rows, id) {
    const clean = rows.filter(m => !deleted(m));
    const ids = new Set([id]); let added = true;
    while (added) {
      added = false;
      for (const m of clean) {
        const relatives = [m.supersedesId, m.supersedes, m.supersededBy].filter(Boolean);
        if (ids.has(m.id) || relatives.some(x => ids.has(x))) {
          for (const x of [m.id, ...relatives]) if (!ids.has(x)) { ids.add(x); added = true; }
        }
      }
    }
    return clean.filter(m => ids.has(m.id)).sort((a, b) => stamp(b) - stamp(a));
  }
  function card(m) {
    const t = typeOf(m), st = status(m);
    return '<button type="button" class="memory-tile" data-memory-id="' + esc(m.id) + '" data-type="' + t + '">'
      + '<div class="tile-top"><span class="tile-icon" aria-hidden="true">' + TYPES[t].icon + '</span><span class="tile-type">' + TYPES[t].label + '</span><span class="tile-more" aria-hidden="true">···</span></div>'
      + '<div class="tile-title">' + esc(title(m)) + '</div><div class="tile-value">' + esc(value(m)) + '</div>'
      + '<div class="tile-meta"><span>' + esc(time(m.timestamp || m.updatedAt)) + '</span><span class="lifecycle ' + (st === "ACTIVE" ? "" : st === "EXPIRED" ? "expired" : "history") + '">' + STATUS[st] + '</span></div></button>';
  }
  function empty(heading, sub, action = false) {
    return '<div class="empty-state"><div class="empty-art" aria-hidden="true"><span class="mini one">◷</span><span class="mini two">⌖</span><span class="mini three">✦</span></div><h3>'
      + esc(heading) + '</h3><p>' + esc(sub) + '</p>' + (action ? '<button type="button" class="primary-button" data-compose>记录第一条记忆</button>' : '') + '</div>';
  }
  const $ = id => document.getElementById(id);
  let bridge, page = "home", view = "grid", category = "ALL", libraryCategory = "ALL", busy = false, detailId = null;
  let turns = [], aiState = "idle";
  function isSpace() { return view === "space" && page === "home"; }
  function modeChanged() {
    if (!bridge) return;
    const enabled = $("llmMode").checked;
    const token = $("llmAccess").value.trim();
    const state = busy ? "busy" : !enabled ? "idle" : !token || aiState === "error" ? "error" : aiState === "ready" ? "ready" : "idle";
    $("modeStatus").dataset.state = state;
    $("modeText").textContent = busy ? "正在处理" : !enabled ? "基础模式" : !token ? "AI · 待配置" : aiState === "error" ? "AI · 连接异常" : aiState === "ready" ? "AI · 已响应" : "AI · 待验证";
    $("composerModeText").textContent = enabled ? "AI 理解" : "基础理解";
  }
  function openSettings() { if (!$("settingsDialog").open) $("settingsDialog").showModal(); }
  function setBusy(on) {
    busy = !!on;
    if (!bridge) return;
    $("btnSend").disabled = busy;
    $("llmMode").disabled = busy;
    $("llmAccess").disabled = busy;
    bridge.input.readOnly = busy;
    document.querySelectorAll("#exampleChips button,#thread button.clarify-chip").forEach(b => b.disabled = busy);
    if ($("detailDialog").open) renderDetail();
    modeChanged();
  }
  function categoryMarkup(rows, selected) {
    return ["ALL", ...Object.keys(TYPES)].map(t => {
      const n = t === "ALL" ? rows.length : rows.filter(m => typeOf(m) === t).length;
      const label = t === "ALL" ? "全部" : TYPES[t].label;
      return '<button type="button" class="' + (selected === t ? "active" : "") + '" data-category="' + t + '" aria-pressed="' + (selected === t) + '">'
        + (t === "ALL" ? "" : '<span class="type-dot" data-type="' + t + '"></span>') + esc(label) + '<span class="count">' + n + '</span></button>';
    }).join("");
  }
  function render() {
    if (!bridge) return;
    const rows = bridge.memories(), active = visibleRows(rows, { lifecycle: "ACTIVE" }), today = new Date().toDateString();
    $("statCount").textContent = active.length;
    $("todayCount").textContent = "今日新增 " + rows.filter(m => !deleted(m) && m.createdAt && new Date(m.createdAt).toDateString() === today).length + " 条";
    $("statTrack").innerHTML = Object.keys(TYPES).map(t => '<span style="flex:' + active.filter(m => typeOf(m) === t).length + ';background:' + TYPES[t].color + '"></span>').join("");
    $("viewGrid").setAttribute("aria-pressed", String(view === "grid"));
    $("viewSpace").setAttribute("aria-pressed", String(view === "space"));
    $("categoryStrip").hidden = view === "space";
    $("memoryGrid").hidden = view === "space";
    $("memorySpace").hidden = view !== "space";
    $("shakeHint").hidden = true; // physical shake is optional; actual rearrange action in space.
    $("btnMotion").classList.toggle("ui-motion-hidden", view !== "space");
    $("memorySubtitle").textContent = view === "space" ? "探索最近的记忆片段 · 完整记录见记忆库" : "当前有效 · " + active.length + " 条";
    $("categoryStrip").innerHTML = categoryMarkup(active, category);
    const shown = visibleRows(active, { category });
    $("memoryGrid").innerHTML = shown.length ? shown.map(card).join("") : empty(active.length ? "这一类记忆还没有记录" : "从第一条记忆开始", active.length ? "换一个分类，或在上方记录一件新的事。" : "记录生活里的位置、偏好、经历和任务。它们会在这里成为可检索的记忆。", active.length === 0);
    if (page !== "home") renderPage();
    if ($("detailDialog").open) renderDetail();
  }
  function showPage(next) {
    page = next;
    $("homeContent").hidden = page !== "home";
    $("secondaryPage").hidden = page === "home";
    document.querySelectorAll("[data-page]").forEach(b => {
      b.classList.toggle("active", b.dataset.page === page);
      if (b.dataset.page === page) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    if (page === "home") bridge.rerender();
    else renderPage();
    window.scrollTo({ top: 0, behavior: "auto" });
  }
  function renderPage() {
    const rows = bridge.memories(), body = $("pageBody");
    $("libraryControls").hidden = page !== "library";
    $("libraryCategories").hidden = page !== "library";
    const metadata = {
      library: ["我的记忆库", "按类型或状态查看完整记忆，搜索原始内容，管理历史版本。"],
      conversations: ["本次对话", "仅展示本次打开页面后的回复，刷新后清空。删除记忆时也会清空此处。"],
      activity: ["记忆动态", "按时间查看存储记录和更新后的版本；点击查看依据。"],
      trash: ["删除记录", "删除后的原文及内容已清除。这里只保留删除时间，不支持恢复。"]
    }[page];
    if (!metadata) return;
    $("pageTitle").textContent = metadata[0]; $("pageDescription").textContent = metadata[1];
    if (page === "library") {
      const all = visibleRows(rows);
      $("libraryCategories").innerHTML = categoryMarkup(all, libraryCategory);
      const result = visibleRows(rows, { category: libraryCategory, lifecycle: $("statusFilter").value, search: $("memorySearch").value, sort: $("sortFilter").value });
      body.innerHTML = '<div class="library-grid">' + (result.length ? result.map(card).join("") : empty("没有匹配的记忆", "调整筛选条件，或回到记忆空间记录新的内容。")) + '</div>';
    } else if (page === "conversations") {
      body.innerHTML = turns.length ? '<div class="conversation-list">' + turns.slice().reverse().map(t => '<article class="conversation-row"><span class="activity-time">' + esc(time(t.at)) + '</span><strong>' + esc(t.input) + '</strong><p>' + esc(t.answer) + '</p></article>').join("") + '</div>' : empty("暂无对话", "在记忆空间发送一条消息，回复会出现在这里。");
    } else if (page === "activity") {
      const list = visibleRows(rows);
      body.innerHTML = list.length ? '<div class="activity-list">' + list.map(m => '<button type="button" class="activity-row" data-memory-id="' + esc(m.id) + '" data-type="' + typeOf(m) + '"><span class="tile-icon">' + TYPES[typeOf(m)].icon + '</span><span class="activity-copy"><strong>' + esc(title(m)) + ' · ' + STATUS[status(m)] + '</strong><p>' + esc(value(m)) + '</p><span class="activity-time">' + esc(time(m.timestamp || m.updatedAt)) + '</span></span><span aria-hidden="true">›</span></button>').join("") + '</div>' : empty("暂无记忆动态", "记录或更新记忆后，此处会展示真实存储记录。");
    } else {
      const list = rows.filter(deleted).sort((a,b) => Date.parse(b.deletedAt || b.updatedAt) - Date.parse(a.deletedAt || a.updatedAt));
      body.innerHTML = list.length ? '<div class="activity-list">' + list.map(m => '<article class="activity-row"><span class="tile-icon">□</span><div class="activity-copy"><strong>已删除记忆</strong><p>内容已清除 · ' + esc(time(m.deletedAt || m.updatedAt)) + '</p></div></article>').join("") + '</div>' : empty("没有删除记录", "已删除的记忆不会被检索或重新展示。");
    }
  }
  function openDetail(id) {
    if (!bridge || !bridge.memories().some(m => m.id === id && !deleted(m))) return;
    detailId = id;
    renderDetail();
    if (!$("detailDialog").open) $("detailDialog").showModal();
  }
  function renderDetail() {
    const rows = bridge.memories();
    const m = rows.find(r => r.id === detailId && !deleted(r));
    if (!m) { $("detailDialog").close(); detailId = null; return; }
    const t = typeOf(m), st = status(m), versions = relatedVersions(rows, detailId);
    $("detailTitle").textContent = title(m);
    $("detailType").textContent = TYPES[t].label + " · " + STATUS[st];
    const hasPriorState = t === "STATE" && st === "ACTIVE" && versions.some(v => v.id !== m.id && v.memoryStatus === "SUPERSEDED");
    const old = versions.length > 1 ? versions.map(v => '<div class="timeline-item"><strong>' + esc(value(v)) + '</strong><p>' + esc(time(v.timestamp || v.updatedAt)) + ' · ' + STATUS[status(v)] + (v.id === m.id ? ' · 当前查看' : '') + '</p></div>').join("") : '<p>暂无已关联的历史版本。</p>';
    $("detailBody").innerHTML = '<div class="detail-value" data-type="' + t + '"><small>' + STATUS[st] + '</small><strong>' + esc(value(m)) + '</strong><small>' + esc(time(m.timestamp || m.updatedAt)) + '</small></div>'
      + '<section class="detail-section"><h3>原始记录</h3><p>' + esc(m.originalText || m.content || "无原始文本") + '</p><small>理解方式：' + (m.source === "ai" ? "AI / 旧版智能解析" : m.source === "rule" ? "基础规则" : "历史记录") + '</small></section>'
      + '<section class="detail-section"><h3>历史变化</h3>' + (versions.length > 1 ? '<div class="timeline">' + old + '</div>' : old) + '</section>'
      + '<div class="detail-actions">' + (st === "ACTIVE" ? '<button type="button" class="secondary-button" data-correct ' + (busy ? "disabled" : "") + '>发起更正</button>' : '')
      + (hasPriorState ? '<p class="delete-warning">该状态存在历史版本。直接删除当前版本可能使旧状态重新生效，请先明确并处理历史版本。</p>' : '<button type="button" class="secondary-button" data-request-delete ' + (busy ? "disabled" : "") + '>删除这条记忆</button>') + '</div>';
  }
  function recordCapture(input, answer) {
    if (!bridge) return;
    turns.push({ input: String(input), answer: String(answer), at: Date.now() });
    if (turns.length > 60) turns.shift();
    if (page === "conversations") renderPage();
  }
  function recordResponse(thread) {
    if (!bridge) return;
    const input = thread.querySelector(".msg.user")?.textContent || "";
    const msg = thread.querySelector(".msg.ai");
    const answer = msg?.querySelector(".ai-answer,.bubble")?.textContent || msg?.textContent || "";
    recordCapture(input, answer);
  }
  function clearConversation() { turns = []; if (bridge && page === "conversations") renderPage(); }
  function choice(text, label, klass = "", attrs = "") {
    return '<button type="button" class="clarify-chip ' + esc(klass) + '" data-text="' + esc(text) + '" ' + attrs + '>' + esc(label) + '</button>';
  }
  function llmResponse(r, pending, inputText) {
    if (!bridge) return null;
    if (r.kind === "FALLBACK" || r.kind === "FAILED") aiState = "error";
    else if (r.meta?.source === "deepseek") aiState = "ready";
    modeChanged();
    const labels = { CLARIFY: "需要确认", ANSWER: "记忆检索结果", SAVED: "记忆已保存", DELETED: "记忆已删除", IGNORE: "无需写入", CANCELLED: "操作已取消", FALLBACK: "AI 暂不可用", FAILED: "操作未完成", NOT_FOUND: "没有找到匹配记忆" };
    let heading = labels[r.kind] || "记忆助手";
    if (pending?.kind === "WRITE") heading = "核对待保存的记忆";
    if (pending?.kind === "DELETE") heading = "确认删除记忆";
    let html = '<section class="ai-panel"><div class="ai-heading"><span class="ai-spark" aria-hidden="true">✦</span>' + heading + '</div><div class="ai-answer">' + esc(r.answer) + '</div>';
    if (pending?.kind === "WRITE") {
      html += pending.candidates.map(c => {
        const t = typeOf(c);
        const matches = visibleRows(bridge.memories(), { lifecycle: "ACTIVE", category: t }).filter(m => t === "STATE" ? m.subject === c.subject : t === "PROFILE" && m.subject === c.subject && m.predicate === c.predicate && printable(m.objectValue) && c.content.includes(printable(m.objectValue)));
        return '<div class="candidate-card" data-type="' + t + '"><small>' + TYPES[t].label + ' · 待确认</small><strong>' + esc(c.subject === "user" ? TYPES[t].label : c.subject) + '</strong>'
          + (matches.length === 1 ? '<div class="compare-values"><div><small>现有相关记忆</small>' + esc(value(matches[0])) + '</div><span aria-hidden="true">→</span><div><small>拟记录内容</small>' + esc(printable(c.object) || c.content) + '</div></div>' : '<div>' + esc(printable(c.object) || c.content) + '</div>')
          + '<div class="source">原文依据：' + esc(c.content) + '</div></div>';
      }).join("") + '<small class="ai-foot">确认后由 Write Policy 决定新增、更新或忽略；尚未写入。本次确认有效期为 2 分钟。</small>';
    }
    if (pending?.kind === "DELETE") html += '<div class="delete-warning">删除会清除原文和内容，无法恢复。请确认对象及范围。</div>';
    if (r.options?.length) {
      html += '<div class="clarify-choices">' + r.options.map(o => choice("选择 " + o.id, o.label, o.id.startsWith("confirm-") ? "confirm" : "", 'data-pending="true"')).join("");
      if (pending?.kind === "WRITE") html += '<button type="button" class="clarify-chip revise-button" data-revise="' + esc(pending.input || inputText) + '">修改原文</button>';
      html += choice("取消", "取消", "", 'data-pending="true"') + '</div>';
    } else if (pending?.kind === "SUPPLEMENT") {
      html += '<div class="clarify-choices">' + choice("", "补充信息", "confirm", 'data-supplement="true" data-pending="true"') + choice("取消", "取消", "", 'data-pending="true"') + '</div>';
    }
    if (r.evidenceIds?.length) {
      const rows = r.evidenceIds.map(id => bridge.memories().find(m => m.id === id && !deleted(m))).filter(Boolean);
      html += rows.map(m => '<button type="button" data-memory-id="' + esc(m.id) + '" class="evidence-card" data-type="' + typeOf(m) + '"><small>' + esc(STATUS[status(m)]) + ' · ' + esc(time(m.timestamp || m.updatedAt)) + '</small><strong>' + esc(r.kind === "SAVED" ? "已保存：" + title(m) : "记忆依据：" + title(m)) + '</strong><div>' + esc(m.originalText || m.content || value(m)) + '</div><small>查看完整记录 ›</small></button>').join("");
    }
    if (r.decisions?.length) html += '<details><summary>查看写入决策</summary><div class="explain-body">' + r.decisions.map(d => esc(ACTIONS[d.action] || d.action) + ' · ' + esc(d.ruleId)).join("<br>") + '</div></details>';
    if (r.meta?.source === "deepseek") html += '<div class="ai-foot">DeepSeek · ' + esc(r.meta.model) + ' · ' + esc(r.meta.elapsedMs) + ' ms</div>';
    if (r.legacy) html += '<div class="clarify-choices">' + choice(inputText, "使用基础模式重新提交", "confirm", 'id="llmFallback"') + '</div><small class="ai-foot">本次未写入；切换后按基础规则重新处理。</small>';
    return html + '</section>';
  }
  function init(api) {
    bridge = api;
    $("todayDate").textContent = new Intl.DateTimeFormat("zh-CN",{ month:"long",day:"numeric",weekday:"long" }).format(new Date());
    $("viewGrid").addEventListener("click", () => { view = "grid"; render(); });
    $("viewSpace").addEventListener("click", () => { view = "space"; render(); bridge.rerender(); });
    $("llmAccess").addEventListener("input", () => { aiState = "idle"; modeChanged(); });
    $("llmMode").addEventListener("change", () => { aiState = "idle"; modeChanged(); });
    for (const id of ["memorySearch","statusFilter","sortFilter"]) $(id).addEventListener(id === "memorySearch" ? "input" : "change", renderPage);
    bridge.input.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if(!busy) bridge.form.requestSubmit(); }
    });
    document.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-open-settings")) openSettings();
      else if (b.hasAttribute("data-close-dialog")) b.closest("dialog")?.close();
      else if (b.dataset.page) showPage(b.dataset.page);
      else if (b.dataset.category) { if (page === "home") category = b.dataset.category; else libraryCategory = b.dataset.category; render(); }
      else if (b.dataset.memoryId) openDetail(b.dataset.memoryId);
      else if (b.hasAttribute("data-revise") && !busy) {
        bridge.clearPending(); bridge.input.value = b.dataset.revise; bridge.input.focus();
      }
      else if (b.hasAttribute("data-compose")) { showPage("home"); bridge.input.focus(); }
      else if (b.hasAttribute("data-correct") && !busy) {
        const m = bridge.memories().find(r => r.id === detailId && !deleted(r));
        if (!m) return;
        $("detailDialog").close(); bridge.clearPending(); showPage("home");
        bridge.input.value = "更正：" + title(m) + "，";
        bridge.input.focus(); bridge.input.setSelectionRange(bridge.input.value.length, bridge.input.value.length);
      } else if (b.hasAttribute("data-request-delete") && !busy) {
        b.parentElement.innerHTML = '<div class="delete-warning">确定删除这条记忆？内容将永久清除，无法恢复。已关联的其他历史记录不会同时删除。</div><button type="button" class="danger-button" data-confirm-delete>确认删除</button><button type="button" class="secondary-button" data-cancel-delete>取消</button>';
      } else if (b.hasAttribute("data-cancel-delete")) renderDetail();
      else if (b.hasAttribute("data-confirm-delete") && !busy) {
        const id = detailId;
        if (bridge.deleteById(id)) { $("detailDialog").close(); clearConversation(); bridge.showToast("已删除这条记忆"); render(); }
        else { renderDetail(); bridge.showToast("未删除，请重试"); }
      }
    });
    $("detailDialog").addEventListener("close", () => { detailId = null; });
    render(); modeChanged();
  }
  const ui = { init, render, isSpace, openSettings, modeChanged, setBusy, openDetail, recordCapture, recordResponse, clearConversation, llmResponse, visibleRows, relatedVersions, title, value, status, esc };
  root.MemoryHookUI = ui;
  if (typeof module !== "undefined") module.exports = ui;
})(typeof globalThis !== "undefined" ? globalThis : this);
