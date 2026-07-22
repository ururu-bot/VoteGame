/* ===================================================================
   まいにちスタンプ  —  アプリ本体
   データはブラウザの localStorage にだけ保存されます（サーバー送信なし）
   =================================================================== */
(() => {
  "use strict";

  const STORE_KEY = "kidsStudyTracker.v1";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ------------------------- テーマ定義 ------------------------- */
  const THEMES = {
    cute:  { name: "かわいい", cls: "theme-cute",
             emojis: ["💖","🌸","⭐","🎀","🦄","✨","🍭","🌈"],
             clearTitle: "だいせいこう！", clearEmoji: "🌸", shake: false },
    game:  { name: "ゲーム",   cls: "theme-game",
             emojis: ["⚔️","🛡️","💥","🏆","⭐","🔥","💎","⚡"],
             clearTitle: "ミッション<br>コンプリート！", clearEmoji: "🏆", shake: true },
    space: { name: "うちゅう", cls: "theme-space",
             emojis: ["🚀","🪐","⭐","🌟","👽","✨","☄️","🛸"],
             clearTitle: "ミッション<br>せいこう！", clearEmoji: "🚀", shake: true },
    ocean: { name: "うみ",     cls: "theme-ocean",
             emojis: ["🐬","🐠","🌊","🐚","⭐","🫧","🐳","🏝️"],
             clearTitle: "だいせいこう！", clearEmoji: "🐬", shake: false },
  };
  const THEME_ORDER = ["cute", "game", "space", "ocean"];

  /* ------------------------- 既定データ ------------------------- */
  function defaultData() {
    return {
      version: 1,
      activeProfileId: null,
      profiles: [
        { id: "p1", name: "おにいちゃん", grade: "中学1年生", emoji: "👦", theme: "game" },
        { id: "p2", name: "いもうと",     grade: "小学5年生", emoji: "👧", theme: "cute" },
      ],
      tasks: {
        p1: [
          { id: "t1", label: "学校の宿題", emoji: "📚", active: true },
          { id: "t2", label: "数学ワーク", emoji: "✏️", active: true },
          { id: "t3", label: "英単語",     emoji: "🔤", active: true },
          { id: "t4", label: "読書",       emoji: "📖", active: true },
        ],
        p2: [
          { id: "t1", label: "学校の宿題", emoji: "📚", active: true },
          { id: "t2", label: "漢字ドリル", emoji: "🈶", active: true },
          { id: "t3", label: "計算ドリル", emoji: "🔢", active: true },
          { id: "t4", label: "音読",       emoji: "🗣️", active: true },
        ],
      },
      goals: { p1: { weekly: 5, monthly: 20 }, p2: { weekly: 5, monthly: 20 } },
      records: { p1: {}, p2: {} },
    };
  }

  /* ------------------------- 状態 ------------------------- */
  let data = load();
  let calMonth = startOfMonth(new Date()); // カレンダー表示中の月
  let settingsPid = null;                  // 設定で編集中のユーザー

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultData();
      const d = JSON.parse(raw);
      // 保険: 欠けフィールドを補完
      const base = defaultData();
      d.profiles = d.profiles || base.profiles;
      d.tasks = d.tasks || {};
      d.goals = d.goals || {};
      d.records = d.records || {};
      d.profiles.forEach(p => {
        d.tasks[p.id] = d.tasks[p.id] || [];
        d.goals[p.id] = d.goals[p.id] || { weekly: 5, monthly: 20 };
        d.records[p.id] = d.records[p.id] || {};
      });
      return d;
    } catch (e) {
      console.warn("読み込み失敗、初期化します", e);
      return defaultData();
    }
  }
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }

  /* ------------------------- 日付ヘルパ ------------------------- */
  function dstr(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function todayStr() { return dstr(new Date()); }
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function weekDates(base) { // 月曜はじまり、baseを含む週の7日
    const d = new Date(base);
    const mon = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - mon);
    const arr = [];
    for (let i = 0; i < 7; i++) { const x = new Date(d); x.setDate(d.getDate() + i); arr.push(dstr(x)); }
    return arr;
  }

  /* ------------------------- データ取得系 ------------------------- */
  const getProfile = (id) => data.profiles.find(p => p.id === id);
  const activeProfile = () => getProfile(data.activeProfileId);
  const activeTasks = (pid) => (data.tasks[pid] || []).filter(t => t.active !== false);
  function getRecord(pid, ds) { return (data.records[pid] || {})[ds] || { done: [], goal: 0 }; }
  function isCleared(pid, ds) {
    const r = (data.records[pid] || {})[ds];
    return !!r && r.goal > 0 && r.done.length >= r.goal;
  }
  function totalStamps(pid) {
    const rec = data.records[pid] || {};
    return Object.values(rec).reduce((s, r) => s + (r.done ? r.done.length : 0), 0);
  }
  function totalClearedDays(pid) {
    const rec = data.records[pid] || {};
    return Object.keys(rec).filter(ds => isCleared(pid, ds)).length;
  }
  function currentStreak(pid) {
    let streak = 0; const d = new Date();
    if (!isCleared(pid, dstr(d))) d.setDate(d.getDate() - 1);
    while (isCleared(pid, dstr(d))) { streak++; d.setDate(d.getDate() - 1); }
    return streak;
  }
  function maxStreak(pid) {
    const days = Object.keys(data.records[pid] || {}).filter(ds => isCleared(pid, ds)).sort();
    let best = 0, run = 0, prev = null;
    for (const ds of days) {
      if (prev) {
        const diff = (new Date(ds) - new Date(prev)) / 86400000;
        run = diff === 1 ? run + 1 : 1;
      } else run = 1;
      best = Math.max(best, run); prev = ds;
    }
    return best;
  }
  function weekClearedCount(pid) {
    return weekDates(new Date()).filter(ds => isCleared(pid, ds)).length;
  }
  function monthClearedCount(pid) {
    const now = new Date(), pre = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return Object.keys(data.records[pid] || {}).filter(ds => ds.startsWith(pre) && isCleared(pid, ds)).length;
  }

  /* =================================================================
     プロフィール選択画面
     ================================================================= */
  function renderSelect() {
    const wrap = $("#profile-cards");
    wrap.innerHTML = "";
    data.profiles.forEach(p => {
      const streak = currentStreak(p.id);
      const btn = document.createElement("button");
      btn.className = "p-card";
      btn.innerHTML = `
        <span class="p-avatar">${p.emoji}</span>
        <span class="p-info">
          <p class="p-name">${escapeHtml(p.name)}</p>
          <p class="p-meta">${escapeHtml(p.grade)} ・ 🔥れんぞく${streak}日</p>
        </span>
        <span class="p-go">▶</span>`;
      btn.addEventListener("click", () => enterMain(p.id));
      wrap.appendChild(btn);
    });
  }

  /* =================================================================
     メイン画面へ
     ================================================================= */
  function applyTheme(pid) {
    const p = getProfile(pid);
    const theme = THEMES[p.theme] || THEMES.cute;
    document.body.className = theme.cls;
  }

  function enterMain(pid) {
    data.activeProfileId = pid; save();
    applyTheme(pid);
    showScreen("main");
    switchTab("today");
    renderHeader();
    renderToday(false);
  }

  function renderHeader() {
    const p = activeProfile();
    $("#header-avatar").textContent = p.emoji;
    $("#header-name").textContent = p.name;
    const total = totalStamps(p.id);
    const lv = Math.floor(total / 10) + 1;
    $("#header-level").textContent = lv;
    $("#header-xp").style.width = `${(total % 10) / 10 * 100}%`;
  }

  /* =================================================================
     今日タブ
     ================================================================= */
  const MESSAGES_DONE = ["ぜんぶできた！すごい！🎉", "きょうもかんぺき！✨", "よくがんばったね！💮"];
  const MESSAGES_GOING = ["その調子！", "あと少し！ファイト！", "がんばってるね！", "いいペース！"];

  function renderToday(animateClearCheck) {
    const p = activeProfile();
    const pid = p.id;
    const ds = todayStr();
    const tasks = activeTasks(pid);
    let rec = getRecord(pid, ds);
    // 今日の目標数 = 有効タスク数（編集で増減する）
    rec.goal = tasks.length;
    // 既に完了記録があるが今は無効化されたタスクを除外
    rec.done = rec.done.filter(id => tasks.some(t => t.id === id));
    setRecord(pid, ds, rec);

    $("#today-date").textContent = formatToday();
    const doneCount = rec.done.length;
    const goal = rec.goal;

    // リング
    const circ = 326.7;
    const prog = goal > 0 ? doneCount / goal : 0;
    $("#ring-fill").style.strokeDashoffset = circ * (1 - prog);
    $("#ring-count").textContent = `${doneCount}/${goal}`;

    // メッセージ
    let msg;
    if (goal === 0) msg = "設定からタスクを追加してね";
    else if (doneCount >= goal) msg = pick(MESSAGES_DONE);
    else msg = pick(MESSAGES_GOING);
    $("#today-message").innerHTML = msg;

    // ストリーク
    $("#streak-days").textContent = currentStreak(pid);

    // タスク一覧
    const list = $("#task-list");
    list.innerHTML = "";
    if (tasks.length === 0) {
      list.innerHTML = `<p class="task-hint">まだタスクがありません。<br>右上の⚙️からついかしてね。</p>`;
    }
    tasks.forEach(t => {
      const done = rec.done.includes(t.id);
      const item = document.createElement("button");
      item.className = "task-item" + (done ? " done" : "");
      item.innerHTML = `
        <span class="task-emoji">${t.emoji || "⭐"}</span>
        <span class="task-label">${escapeHtml(t.label)}</span>
        <span class="task-stamp">✓</span>`;
      item.addEventListener("click", () => toggleTask(t.id));
      list.appendChild(item);
    });

    renderHeader();

    // 全部達成のお祝い判定
    if (animateClearCheck && goal > 0 && doneCount >= goal) {
      celebrate();
    }
  }

  function setRecord(pid, ds, rec) {
    data.records[pid] = data.records[pid] || {};
    if (rec.done.length === 0 && rec.goal === 0) { delete data.records[pid][ds]; }
    else data.records[pid][ds] = rec;
  }

  function toggleTask(taskId) {
    const p = activeProfile(); const ds = todayStr();
    const tasks = activeTasks(p.id);
    let rec = getRecord(p.id, ds);
    rec.goal = tasks.length;
    const wasCleared = rec.done.length >= rec.goal && rec.goal > 0;
    if (rec.done.includes(taskId)) rec.done = rec.done.filter(x => x !== taskId);
    else rec.done.push(taskId);
    setRecord(p.id, ds, rec);
    save();
    const nowCleared = rec.done.length >= rec.goal && rec.goal > 0;
    renderToday(nowCleared && !wasCleared);
    vibrate(nowCleared && !wasCleared ? [30, 40, 60] : 20);
  }

  /* =================================================================
     お祝い演出
     ================================================================= */
  function celebrate() {
    const p = activeProfile();
    const theme = THEMES[p.theme] || THEMES.cute;
    $("#celebrate-emoji").textContent = theme.clearEmoji;
    $("#celebrate-title").innerHTML = theme.clearTitle;

    // 週・月の節目メッセージ
    const wc = weekClearedCount(p.id), mc = monthClearedCount(p.id);
    const wg = data.goals[p.id].weekly, mg = data.goals[p.id].monthly;
    let sub = `れんぞく ${currentStreak(p.id)} 日 めざせつづけよう！`;
    if (mc === mg) sub = `🎊 今月の目標 ${mg}日 たっせい！すごい！`;
    else if (wc === wg) sub = `🎉 今週の目標 ${wg}日 たっせい！`;
    $("#celebrate-sub").textContent = sub;

    const ov = $("#celebrate");
    ov.classList.remove("hidden");
    startConfetti(theme.emojis);
    if (theme.shake) { document.body.classList.add("shake"); setTimeout(() => document.body.classList.remove("shake"), 500); }
    vibrate([40, 60, 40, 60, 120]);
  }
  $("#celebrate-close").addEventListener("click", () => {
    $("#celebrate").classList.add("hidden");
    stopConfetti();
  });

  /* -------- 紙吹雪（絵文字パーティクル） -------- */
  let confettiRAF = null;
  function startConfetti(emojis) {
    const cv = $("#confetti");
    const ctx = cv.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const W = window.innerWidth, H = window.innerHeight;
    const N = 70;
    const parts = Array.from({ length: N }, () => ({
      x: Math.random() * W, y: -20 - Math.random() * H,
      vy: 2 + Math.random() * 3, vx: (Math.random() - 0.5) * 2,
      s: 18 + Math.random() * 20, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
      e: emojis[(Math.random() * emojis.length) | 0],
    }));
    const t0 = performance.now();
    function frame(now) {
      ctx.clearRect(0, 0, W, H);
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y > H + 30) { p.y = -30; p.x = Math.random() * W; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.font = `${p.s}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(p.e, 0, 0); ctx.restore();
      });
      if (now - t0 < 6000 && confettiRAF !== null) confettiRAF = requestAnimationFrame(frame);
    }
    confettiRAF = requestAnimationFrame(frame);
  }
  function stopConfetti() {
    if (confettiRAF) cancelAnimationFrame(confettiRAF);
    confettiRAF = null;
    const cv = $("#confetti");
    cv.getContext("2d").clearRect(0, 0, cv.width, cv.height);
  }

  /* =================================================================
     カレンダータブ
     ================================================================= */
  function renderCalendar() {
    const p = activeProfile(); const pid = p.id;
    const g = data.goals[pid];

    // サマリー
    const wc = weekClearedCount(pid), mc = monthClearedCount(pid), tot = totalStamps(pid);
    $("#sum-week").textContent = wc;
    $("#sum-month").textContent = mc;
    $("#sum-total").textContent = tot;
    $("#week-goal-lbl").textContent = `/ ${g.weekly}にち`;
    $("#month-goal-lbl").textContent = `/ ${g.monthly}にち`;
    $("#week-bar").style.width = `${Math.min(100, wc / g.weekly * 100)}%`;
    $("#month-bar").style.width = `${Math.min(100, mc / g.monthly * 100)}%`;

    // 月グリッド
    $("#cal-title").textContent = `${calMonth.getFullYear()}年 ${calMonth.getMonth() + 1}月`;
    const grid = $("#cal-grid"); grid.innerHTML = "";
    const first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
    const lead = (first.getDay() + 6) % 7; // 月曜はじまりの空白数
    const daysInMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
    for (let i = 0; i < lead; i++) {
      const c = document.createElement("div"); c.className = "cal-cell empty"; grid.appendChild(c);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dsd = `${calMonth.getFullYear()}-${String(calMonth.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const cell = document.createElement("div");
      cell.className = "cal-cell";
      const rec = (data.records[pid] || {})[dsd];
      const cleared = isCleared(pid, dsd);
      const partial = rec && rec.done.length > 0 && !cleared;
      if (cleared) cell.classList.add("cleared");
      else if (partial) cell.classList.add("partial");
      if (dsd === todayStr()) cell.classList.add("today");
      const stamp = cleared ? stampEmoji(p) : "";
      cell.innerHTML = `<span class="daynum">${d}</span><span class="cell-stamp">${stamp}</span>`;
      grid.appendChild(cell);
    }
  }
  function stampEmoji(p) {
    const theme = THEMES[p.theme] || THEMES.cute;
    return theme.clearEmoji;
  }
  $("#cal-prev").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); });
  $("#cal-next").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); });

  /* =================================================================
     ごほうびタブ（メダル）
     ================================================================= */
  function badgeDefs(pid) {
    const g = data.goals[pid];
    return [
      { ico: "🌱", name: "はじめの一歩", desc: "スタンプ1こ", ok: () => totalStamps(pid) >= 1 },
      { ico: "🔥", name: "3日つづけた",  desc: "れんぞく3日", ok: () => maxStreak(pid) >= 3 },
      { ico: "⭐", name: "1週間せいか",  desc: "れんぞく7日", ok: () => maxStreak(pid) >= 7 },
      { ico: "🌟", name: "2週間せいか",  desc: "れんぞく14日", ok: () => maxStreak(pid) >= 14 },
      { ico: "👑", name: "1ヶ月せいか",  desc: "れんぞく30日", ok: () => maxStreak(pid) >= 30 },
      { ico: "🎯", name: "今週たっせい", desc: `週${g.weekly}日`, ok: () => weekClearedCount(pid) >= g.weekly },
      { ico: "🏆", name: "今月たっせい", desc: `月${g.monthly}日`, ok: () => monthClearedCount(pid) >= g.monthly },
      { ico: "🥉", name: "スタンプ50",   desc: "ごうけい50", ok: () => totalStamps(pid) >= 50 },
      { ico: "🥈", name: "スタンプ100",  desc: "ごうけい100", ok: () => totalStamps(pid) >= 100 },
      { ico: "🥇", name: "スタンプ300",  desc: "ごうけい300", ok: () => totalStamps(pid) >= 300 },
      { ico: "💪", name: "がんばり10日", desc: "たっせい10日", ok: () => totalClearedDays(pid) >= 10 },
      { ico: "💎", name: "がんばり50日", desc: "たっせい50日", ok: () => totalClearedDays(pid) >= 50 },
    ];
  }
  function renderReward() {
    const pid = data.activeProfileId;
    const defs = badgeDefs(pid);
    const grid = $("#badge-grid"); grid.innerHTML = "";
    let earned = 0;
    defs.forEach(b => {
      const ok = b.ok();
      if (ok) earned++;
      const el = document.createElement("div");
      el.className = "badge " + (ok ? "earned" : "locked");
      el.innerHTML = `<span class="b-ico">${ok ? b.ico : "❔"}</span>
        <span class="b-name">${b.name}</span><span class="b-desc">${b.desc}</span>`;
      grid.appendChild(el);
    });
    $("#badge-count").textContent = earned;
  }

  /* =================================================================
     タブ切替 / 画面切替
     ================================================================= */
  function switchTab(tab) {
    $$(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
    $$(".tab-panel").forEach(p => p.classList.add("hidden"));
    $(`#tab-${tab}`).classList.remove("hidden");
    if (tab === "today") renderToday(false);
    if (tab === "calendar") { calMonth = startOfMonth(new Date()); renderCalendar(); }
    if (tab === "reward") renderReward();
  }
  $$(".nav-btn").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  function showScreen(name) {
    $$(".screen").forEach(s => s.classList.add("hidden"));
    $(`#screen-${name}`).classList.remove("hidden");
  }

  /* =================================================================
     設定画面
     ================================================================= */
  function openSettings() {
    settingsPid = settingsPid || data.activeProfileId || data.profiles[0].id;
    // 設定画面はテーマ色を現在ユーザーに合わせる（未選択なら最初の子）
    applyTheme(data.activeProfileId || data.profiles[0].id);
    renderSettings();
    showScreen("settings");
  }
  function renderSettings() {
    // --- ユーザー編集 ---
    const wrap = $("#settings-profiles"); wrap.innerHTML = "";
    data.profiles.forEach(p => {
      const row = document.createElement("div");
      row.className = "settings-profile-row";
      row.innerHTML = `
        <div class="spr-top">
          <button class="spr-emoji-btn" data-emoji="${p.id}">${p.emoji}</button>
          <input class="spr-name-input" type="text" value="${escapeAttr(p.name)}" data-name="${p.id}" placeholder="なまえ" />
        </div>
        <input type="text" value="${escapeAttr(p.grade)}" data-grade="${p.id}" placeholder="がくねん（例：中学1年生）" />
        <div class="theme-chips" data-theme-for="${p.id}"></div>`;
      wrap.appendChild(row);
      const chips = $(".theme-chips", row);
      THEME_ORDER.forEach(key => {
        const c = document.createElement("button");
        c.className = `theme-chip tc-${key}` + (p.theme === key ? " sel" : "");
        c.textContent = THEMES[key].name;
        c.addEventListener("click", () => { p.theme = key; save(); renderSettings(); applyTheme(data.activeProfileId || data.profiles[0].id); });
        chips.appendChild(c);
      });
    });
    // 名前・学年の入力反映
    $$("[data-name]", wrap).forEach(inp => inp.addEventListener("input", e => { getProfile(e.target.dataset.name).name = e.target.value; save(); }));
    $$("[data-grade]", wrap).forEach(inp => inp.addEventListener("input", e => { getProfile(e.target.dataset.grade).grade = e.target.value; save(); }));
    $$("[data-emoji]", wrap).forEach(btn => btn.addEventListener("click", e => {
      const p = getProfile(e.target.dataset.emoji);
      const v = prompt("アイコンにする絵文字を入力してください", p.emoji);
      if (v && v.trim()) { p.emoji = v.trim().slice(0, 4); save(); renderSettings(); }
    }));

    // --- タスク編集：ユーザーピッカー ---
    const picker = $("#settings-profile-picker"); picker.innerHTML = "";
    data.profiles.forEach(p => {
      const b = document.createElement("button");
      b.className = "pp-btn" + (settingsPid === p.id ? " sel" : "");
      b.innerHTML = `${p.emoji} ${escapeHtml(p.name)}`;
      b.addEventListener("click", () => { settingsPid = p.id; renderSettings(); });
      picker.appendChild(b);
    });

    renderTaskEditor();

    // --- 目標 ---
    const g = data.goals[settingsPid];
    $("#goal-weekly").value = g.weekly;
    $("#goal-monthly").value = g.monthly;
  }

  function renderTaskEditor() {
    const box = $("#settings-tasks"); box.innerHTML = "";
    const list = data.tasks[settingsPid] || (data.tasks[settingsPid] = []);
    list.forEach((t, idx) => {
      const row = document.createElement("div");
      row.className = "task-edit-row";
      row.innerHTML = `
        <button class="te-emoji" title="絵文字">${t.emoji || "⭐"}</button>
        <input class="te-label" type="text" value="${escapeAttr(t.label)}" placeholder="タスク名" />
        <label class="te-toggle" title="今日出す"><input type="checkbox" ${t.active !== false ? "checked" : ""}/></label>
        <button class="te-del" title="さくじょ">🗑️</button>`;
      // 絵文字
      $(".te-emoji", row).addEventListener("click", () => {
        const v = prompt("タスクの絵文字を入力してください", t.emoji || "⭐");
        if (v && v.trim()) { t.emoji = v.trim().slice(0, 4); save(); renderTaskEditor(); }
      });
      // ラベル
      $(".te-label", row).addEventListener("input", e => { t.label = e.target.value; save(); });
      // 有効/無効（今日出すか）
      $(".te-toggle input", row).addEventListener("change", e => { t.active = e.target.checked; save(); });
      // 削除
      $(".te-del", row).addEventListener("click", () => {
        if (confirm(`「${t.label}」を削除しますか？`)) { list.splice(idx, 1); save(); renderTaskEditor(); }
      });
      box.appendChild(row);
    });
    const add = document.createElement("button");
    add.className = "add-task-btn";
    add.textContent = "＋ タスクをついか";
    add.addEventListener("click", () => {
      list.push({ id: "t" + Date.now(), label: "あたらしいタスク", emoji: "⭐", active: true });
      save(); renderTaskEditor();
    });
    box.appendChild(add);
  }

  // 目標入力
  $("#goal-weekly").addEventListener("input", e => {
    const v = clampInt(e.target.value, 1, 7); data.goals[settingsPid].weekly = v; save();
  });
  $("#goal-monthly").addEventListener("input", e => {
    const v = clampInt(e.target.value, 1, 31); data.goals[settingsPid].monthly = v; save();
  });

  /* ---- データ 書き出し / 読み込み / リセット ---- */
  $("#btn-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `stamp-backup-${todayStr()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("バックアップを書き出しました");
  });
  $("#btn-import").addEventListener("click", () => $("#import-file").click());
  $("#import-file").addEventListener("change", e => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (!d.profiles) throw new Error("形式がちがいます");
        data = d; save(); settingsPid = data.profiles[0].id;
        renderSettings(); renderSelect();
        toast("バックアップを読み込みました");
      } catch (err) { alert("読み込みに失敗しました: " + err.message); }
    };
    reader.readAsText(file);
    e.target.value = "";
  });
  $("#btn-reset").addEventListener("click", () => {
    if (confirm("すべてのデータを消して最初からにします。よろしいですか？")) {
      data = defaultData(); save(); settingsPid = data.profiles[0].id;
      renderSettings(); renderSelect();
      toast("リセットしました");
    }
  });

  /* =================================================================
     画面遷移ボタン
     ================================================================= */
  $("#btn-open-settings-from-select").addEventListener("click", openSettings);
  $("#btn-open-settings").addEventListener("click", openSettings);
  $("#btn-close-settings").addEventListener("click", () => {
    if (data.activeProfileId) { applyTheme(data.activeProfileId); enterMain(data.activeProfileId); }
    else { renderSelect(); showScreen("select"); }
  });
  $("#btn-switch-profile").addEventListener("click", () => {
    renderSelect(); showScreen("select");
    document.body.className = "theme-cute";
  });

  /* =================================================================
     便利関数
     ================================================================= */
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function clampInt(v, lo, hi) { v = parseInt(v, 10); if (isNaN(v)) v = lo; return Math.max(lo, Math.min(hi, v)); }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function escapeAttr(s) { return escapeHtml(s); }
  function vibrate(pat) { if (navigator.vibrate) try { navigator.vibrate(pat); } catch (e) {} }
  function formatToday() {
    const d = new Date();
    const w = ["日", "月", "火", "水", "木", "金", "土"][d.getDay()];
    return `${d.getMonth() + 1}月${d.getDate()}日（${w}）`;
  }
  let toastTimer = null;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hidden"), 2200);
  }

  /* =================================================================
     起動
     ================================================================= */
  function boot() {
    renderSelect();
    if (data.activeProfileId && getProfile(data.activeProfileId)) {
      enterMain(data.activeProfileId);
    } else {
      showScreen("select");
    }
    // Service Worker 登録（オフライン対応・任意）
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {});
      });
    }
  }
  boot();
})();
