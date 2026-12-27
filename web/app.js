import {
  icon,
  Card,
  button as btn,
  tool,
  esc,
  bands,
  suitsOrder,
  faceArt,
} from "./kit.js";
import { hints } from "./hints.js";
import { rank, ranks, shapes } from "./rules.js";
const $ = (id) => document.getElementById(id),
  panel = $("panel"),
  nick = $("nickname"),
  room = $("room"),
  home = $("home"),
  body = document.body;
let ws,
  state,
  key,
  retry = 0,
  timer,
  selected = [],
  options = [],
  noticeTimer,
  connected = false,
  dialog = "",
  startTime = 0,
  turnId = "",
  hintIndex = 0,
  drag,
  joining = false;
const pref = {
  theme: 0,
  seconds: 30,
  rows: "auto",
  motion: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  ...JSON.parse(localStorage.dtPrefs || "{}"),
};
nick.value = localStorage.dtName || "玩家";
nick.onchange = () => (localStorage.dtName = nick.value.trim());
const urlCode = new URLSearchParams(location.search).get("room") || "";
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
function theme() {
  body.dataset.theme = pref.theme;
  body.classList.toggle("still", !pref.motion);
  $("themes").innerHTML = suitsOrder
    .map(
      (s) =>
        '<button class="theme suit' +
        s +
        '" aria-pressed="' +
        (pref.theme === s) +
        '" data-action="theme:' +
        s +
        '">' +
        icon(s) +
        "<span>" +
        bands[s] +
        "</span></button>",
    )
    .join("");
  localStorage.dtPrefs = JSON.stringify(pref);
}
theme();
function note(s) {
  $("notice").textContent = s;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").textContent = ""), 3000);
}
function send(t, data = {}) {
  if (ws?.readyState !== 1 || (!connected && t !== "join"))
    return note("连接尚未恢复");
  ws.send(JSON.stringify({ t, v: state?.v, ...data }));
}
function busy(flag) {
  joining = flag;
  for (const el of document.querySelectorAll("#create,#join,#enter,#watch"))
    el.disabled = flag;
}
function enter(code, watch = false) {
  if (!nick.value.trim()) {
    panel.close();
    nick.focus();
    return note("请输入昵称");
  }
  if (!/^\d{6}$/.test(code)) return note("请填写六位房间号");
  panel.close();
  busy(true);
  key = code;
  localStorage.dtName = nick.value.trim();
  history.replaceState(null, "", "/?room=" + key);
  const idKey = "dt:" + key;
  const id = (localStorage[idKey] ??= Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join(""));
  function connect() {
    clearTimeout(timer);
    const socket = (ws = new WebSocket(
      location.origin.replace(/^http/, "ws") + "/ws/" + key,
    ));
    const deadline = setTimeout(() => {
      if (socket === ws && !connected) socket.close();
    }, 12000);
    socket.onopen = () => {
      if (socket === ws) send("join", { name: nick.value, id, watch });
    };
    socket.onmessage = (e) => {
      if (socket !== ws) return;
      const data = JSON.parse(e.data);
      if (data.error) {
        if (panel.open) panel.querySelector("output").textContent = data.error;
        else note(data.error);
        return;
      }
      clearTimeout(deadline);
      connected = true;
      busy(false);
      if (data.options) {
        if (state.v === data.v) {
          options = data.options;
          selected = data.cards;
          openPanel("options");
        }
        return;
      }
      const old = state;
      state = data;
      retry = 0;
      home.hidden = true;
      room.hidden = false;
      if (
        old?.v === state.v &&
        old?.me === data.me &&
        old.viewers.join("\n") === data.viewers.join("\n") &&
        old?.players.every((p, j) => p?.online === data.players[j]?.online)
      ) {
        updateChat();
        if ($("network")) $("network").innerHTML = network();
        refreshSelection();
        return;
      }
      if (dialog === "options") panel.close();
      if (dialog === "records" && panel.open) openPanel("records");
      drag = null;
      options = [];
      hintIndex = 0;
      selected = selected.filter((c) => state.game?.hand.includes(c));
      const finishedMove =
        old?.game?.turn === state.me && old?.game?.turn !== state.game?.turn;
      const returned = old?.game?.allowed.length && !state.game?.allowed.length;
      if (finishedMove || returned || !active()) selected = [];
      draw(old);
      updateChat();
    };
    socket.onclose = (e) => {
      clearTimeout(deadline);
      if (socket !== ws) return;
      connected = false;
      if (e.code >= 4000 || (!state && retry >= 2)) {
        busy(false);
        panel.close();
        room.hidden = true;
        home.hidden = false;
        state = null;
        retry = 0;
        selected = [];
        turnId = "";
        history.replaceState(null, "", "/");
        note(e.reason || "连接失败，请重试");
        return;
      }
      if (state) {
        $("network").innerHTML = network();
        refreshSelection();
      }
      timer = setTimeout(connect, Math.min(8000, 400 * 2 ** retry++));
    };
  }
  connect();
}
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (
    hiddenAt &&
    Date.now() - hiddenAt > 15000 &&
    state &&
    ws?.readyState === 1
  )
    ws.close();
});
const active = () => state?.game && state.game.turn >= 0;
const pending = () =>
  active() && state.game.tribute.some((t) => t.back == null);
const mine = () => active() && !pending() && state.me === state.game.turn;
const who = (i) => esc(state.players[i]?.name || "空位");
const team = (j) => (j % 2 ? "红队" : "蓝队");
const network = () => icon("network") + (connected ? "在线" : "重连中");
function seat(j) {
  const { players, me, game: g, host } = state,
    p = players[j],
    isMe = j === me;
  const pos = ["south", "east", "north", "west"][(j - Math.max(me, 0) + 4) % 4],
    turn =
      active() &&
      (pending()
        ? g.tribute.some((t) => t.to === j && t.back == null)
        : j === g.turn);
  let status = !p
    ? ""
    : !p.online
      ? "离线"
      : !active()
        ? p.ready
          ? "已准备"
          : "未准备"
        : g.order.includes(j)
          ? ["头游", "二游", "三游"][g.order.indexOf(j)]
          : turn
            ? pending()
              ? "还贡中"
              : "出牌中"
            : g.passes.includes(j)
              ? "不出"
              : "等待";
  const rest =
    p && active() && !g.order.includes(j)
      ? isMe
        ? g.hand.length
        : g.remaining[j]
      : null;
  const label =
    me < 0 ? team(j) : isMe ? "我" : (me + 2) % 4 === j ? "队友" : "对手";
  return (
    '<div class="player ' +
    pos +
    (turn ? " turn" : "") +
    (!p ? " vacant" : "") +
    '">' +
    (p
      ? '<div class="portrait">' +
        faceArt(j + "-q") +
        (turn
          ? '<svg class="ring" viewBox="0 0 100 100"><circle pathLength="100" cx="50" cy="50" r="47"/></svg><time></time>'
          : "") +
        "</div>"
      : "") +
    '<div class="info"><div><b>' +
    who(j) +
    '</b><small class="team' +
    (j % 2) +
    '">' +
    label +
    "</small></div>" +
    (p
      ? "<span>" +
        (!active() && host === j ? "房主 · " : "") +
        status +
        (rest != null
          ? " · " + rest + " 张"
          : active() && !g.order.includes(j)
            ? " · 10+ 张"
            : "") +
        "</span>"
      : btn("sit:" + j, "入座", "plus")) +
    "</div></div>"
  );
}
function draw(old) {
  const r = state,
    g = r.game,
    i = r.me,
    a = active(),
    awaiting = pending(),
    l = g?.level ?? r.level;
  const last = r.history.at(-1),
    side = Math.max(0, i) % 2;
  const turnKey = a
    ? [
        key,
        r.history.length,
        g.turn,
        g.tribute.map((t) => t.back).join(),
        g.last?.cards.join(","),
        g.passes.join(","),
        awaiting,
      ].join("/")
    : "";
  if (turnId !== turnKey) {
    startTime = Date.now();
    turnId = turnKey;
  }
  const score =
    r.mode === "single"
      ? "单局"
      : [side, 1 - side]
          .map(
            (j, n) =>
              '<span class="team' +
              j +
              '">' +
              (i < 0 ? team(j) : n ? "对方" : "我方") +
              " <b>" +
              ranks[r.score.levels[j]] +
              "</b></span>",
          )
          .join("");
  let html =
    "<nav>" +
    (!a || i < 0 ? tool("leave", "退出房间", "back") : "") +
    '<button data-action="invite" title="复制邀请链接">房间 ' +
    key +
    icon("copy") +
    '</button><div class="score">' +
    score +
    '</div><span class="spacer"></span><span class="level">本局 ' +
    icon(1) +
    ranks[l] +
    '</span><span id="network">' +
    network() +
    "</span>" +
    tool("chat", "聊天", "chat") +
    tool("records", "战绩与观战", "stats") +
    tool("settings", "设置", "settings") +
    "</nav>";
  html +=
    '<section class="arena ' +
    (a && i >= 0 ? "live" : "waiting") +
    '"><div class="felt"><div class="mark">放课后掼蛋</div></div>' +
    r.players.map((_, j) => seat(j)).join("");
  if (!a) {
    html +=
      '<div class="center wait"><h2>' +
      (g
        ? r.score.champ != null
          ? team(r.score.champ) + "过 A 成功"
          : team(last.order[0]) + "获胜"
        : "等待开场") +
      "</h2>";
    if (g)
      html +=
        "<p>" + last.order.map((j) => esc(last.names[j])).join(" → ") + "</p>";
    else if (r.host === i)
      html +=
        '<div class="setup"><select aria-label="模式" id="mode"><option value="match">完整升级</option><option value="single" ' +
        (r.mode === "single" ? "selected" : "") +
        ">单局</option></select>" +
        (r.mode === "single"
          ? '<select aria-label="级牌" id="level">' +
            ranks
              .slice(0, 13)
              .map(
                (x, j) =>
                  '<option value="' +
                  j +
                  '" ' +
                  (j === l ? "selected" : "") +
                  ">打 " +
                  x +
                  "</option>",
              )
              .join("") +
            "</select>"
          : "") +
        "</div>";
    html +=
      "<p>" +
      r.players.filter((q) => q?.online && q.ready).length +
      " / 4 已准备 · " +
      r.viewers.length +
      ' 人观战</p><div class="buttons">' +
      btn("invite", "邀请", "copy") +
      (i >= 0
        ? btn(
            "ready",
            r.players[i].ready ? "取消准备" : g ? "准备下一副" : "准备",
            "check",
            "primary",
          )
        : "") +
      "</div></div>";
  } else {
    if (awaiting)
      html +=
        '<div class="center"><b>进贡与还贡</b>' +
        g.tribute
          .map(
            (t) =>
              "<p>" +
              who(t.from) +
              " → " +
              who(t.to) +
              " · " +
              ranks[rank(t.give)] +
              (t.back == null ? " 等待还贡" : " 已还") +
              "</p>",
          )
          .join("") +
        "</div>";
    else
      html +=
        '<div class="center playzone">' +
        (g.last
          ? '<div class="played">' +
            g.last.cards.map((c, k) => Card(c, l, { index: k })).join("") +
            '</div><div class="lastlabel">' +
            who(g.last.seat) +
            " · " +
            g.last.shape.label +
            "</div>"
          : "<h2>" +
            (mine() ? "请你领出" : who(g.turn) + " 领出") +
            "</h2><p>" +
            esc(g.note) +
            "</p>") +
        "</div>";
    if (i >= 0) {
      html +=
        '<div class="actions">' +
        (awaiting
          ? g.allowed.length
            ? btn("return", "还贡", "", "primary ticket", true)
            : "等待其他人还贡"
          : mine()
            ? btn("pass", "不出", "", "quiet", !g.last) +
              btn("hint", "提示", "hint") +
              btn("play", "出牌", "", "primary ticket", true)
            : "<span>等待 " + who(g.turn) + " 出牌</span>") +
        "</div>";
    }
  }
  html += "</section>";
  if (a && i >= 0)
    html +=
      '<div class="hand" aria-label="我的手牌"></div><div class="handtools">' +
      tool("clear", "清空选择", "undo") +
      tool("rows", "切换单双排", "cards") +
      "</div>";
  room.innerHTML = html;
  if (a && i >= 0) layout();
  refreshSelection();
  tick();
  effects(old);
}
function layout() {
  const hand = room.querySelector(".hand");
  if (!hand) return;
  if (!state.game.hand.length) {
    hand.replaceChildren();
    return;
  }
  const { level, hand: cards, allowed } = state.game,
    n = cards.length;
  const width = hand.clientWidth,
    h = hand.clientHeight;
  const rows =
    (pref.rows === "2" ||
      (pref.rows === "auto" && width / n < 27) ||
      width / n < 19) &&
    n > 1
      ? 2
      : 1;
  const per = Math.ceil(n / rows);
  const cw = Math.min(
      146,
      h / (rows === 2 ? 2.64 : 1.4),
      width / Math.min(4, per),
    ),
    ch = cw * 1.4;
  const gap = Math.min(cw + 5, (width - cw) / Math.max(1, per - 1));
  hand.style.setProperty("--cw", cw + "px");
  hand.style.setProperty("--gap", gap + "px");
  hand.style.setProperty("--corner", Math.min(gap, cw * 0.48) + "px");
  hand.style.setProperty("--ch", ch + "px");
  hand.dataset.rows = rows;
  hand.classList.toggle("stacked", gap < cw * 0.72);
  hand.innerHTML = Array.from({ length: rows }, (_, row) => {
    const list = cards.slice(row * per, (row + 1) * per);
    return (
      '<div class="row" style="width:' +
      (cw + (list.length - 1) * gap) +
      'px">' +
      list
        .map((c, j) =>
          Card(c, level, {
            hand: true,
            selected: selected.includes(c),
            allowed: allowed.includes(c),
            index: j,
          }),
        )
        .join("") +
      "</div>"
    );
  }).join("");
}
window.addEventListener("resize", () => {
  drag = null;
  layout();
});
function refreshSelection() {
  for (const el of room.querySelectorAll("[data-card]")) {
    const yes = selected.includes(+el.dataset.card);
    el.classList.toggle("up", yes);
    el.setAttribute("aria-pressed", yes);
  }
  const g = state?.game;
  const disable = (a, b) => {
    const el = room.querySelector('[data-action="' + a + '"]');
    if (el) el.disabled = b || !connected;
  };
  disable("play", !mine() || !shapes(selected, g.level, g.last?.shape).length);
  disable("pass", !g?.last);
  disable("hint", !mine());
  disable("clear", !selected.length);
  disable("return", selected.length !== 1 || !g?.allowed.includes(selected[0]));
}
function pick(ids, initial) {
  selected = initial
    .filter((c) => !ids.includes(c))
    .concat(ids.filter((c) => !initial.includes(c)));
  refreshSelection();
}
room.onpointerdown = (e) => {
  const card = e.target.closest("[data-card]");
  if (!card || e.button !== 0 || !e.isPrimary) return;
  e.preventDefault();
  room.setPointerCapture(e.pointerId);
  const row = card.parentElement,
    items = [...row.children].map((b) => +b.dataset.card);
  drag = {
    id: e.pointerId,
    initial: selected.slice(),
    start: items.indexOf(+card.dataset.card),
    items,
    left: row.getBoundingClientRect().left,
    gap: parseFloat(getComputedStyle(row).getPropertyValue("--gap")),
  };
  pick([+card.dataset.card], drag.initial);
};
room.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const { initial, start, items, left, gap } = drag;
  const end = Math.min(
    items.length - 1,
    Math.max(0, Math.floor((e.clientX - left) / gap)),
  );
  pick(items.slice(Math.min(start, end), Math.max(start, end) + 1), initial);
};
room.onpointerup = room.onlostpointercapture = (e) => {
  if (drag?.id === e.pointerId) drag = null;
};
room.onpointercancel = () => {
  if (drag) selected = drag.initial;
  drag = null;
  refreshSelection();
};
function tick() {
  if (!state) return;
  const secs = pref.seconds;
  const left = Math.max(0, secs - (Date.now() - startTime) / 1000);
  for (const t of room.querySelectorAll("time")) {
    t.hidden = !secs;
    t.textContent = Math.ceil(left) + "s";
    t.previousElementSibling.style.setProperty(
      "--pct",
      secs ? (100 * left) / secs : 100,
    );
  }
}
setInterval(tick, 250);
function updateChat() {
  if (dialog !== "chat") return;
  $("log").innerHTML =
    state.chat.map((s) => "<p>" + esc(s) + "</p>").join("") || "还没有消息";
  $("log").scrollTop = $("log").scrollHeight;
}
function openPanel(type) {
  dialog = type;
  const r = state;
  let title = "",
    h = "";
  if (type === "join") {
    title = "加入房间";
    h =
      '<label>昵称<input id="joinName" maxlength="14" value="' +
      esc(nick.value) +
      '" autocomplete="nickname"></label><label>六位房间号<input id="code" inputmode="numeric" maxlength="6" value="' +
      (/^\d{6}$/.test(urlCode) ? urlCode : "") +
      '"></label><div class="buttons"><button id="watch" data-action="watch">' +
      icon("eye") +
      '观战</button><button class="primary" id="enter" data-action="enter">加入房间</button></div>';
  } else if (type === "settings") {
    title = "偏好设置";
    const select = (id, label, values) =>
      "<label>" +
      label +
      '<select data-pref="' +
      id +
      '">' +
      values
        .map(
          ([k, v]) =>
            '<option value="' +
            k +
            '" ' +
            (String(pref[id]) === String(k) ? "selected" : "") +
            ">" +
            v +
            "</option>",
        )
        .join("") +
      "</select></label>";
    h =
      select(
        "theme",
        "乐队主题",
        suitsOrder.map((s) => [s, bands[s]]),
      ) +
      select("rows", "手牌排列", [
        ["auto", "自动"],
        [1, "单排"],
        [2, "双排"],
      ]) +
      select("seconds", "思考提醒", [
        [0, "关闭"],
        [15, "15 秒"],
        [30, "30 秒"],
        [60, "60 秒"],
      ]) +
      select("motion", "动画", [
        [true, "开启"],
        [false, "关闭"],
      ]) +
      "<p>提醒仅在本机显示，超时不会自动出牌。窄屏下优先保证牌面可读。</p>" +
      btn("credits", "素材说明", "music");
  } else if (type === "credits") {
    title = "素材说明";
    h =
      '<p>下北泽夜景 / Guwashi · CC BY 2.0<br>川崎站东口 / Euph0956 · CC BY 4.0<br>武藏野北高校 / Itasan Returns · CC BY-SA 4.0</p><a href="/art/credits.html" target="_blank" rel="noopener">照片来源与许可</a>';
  } else if (type === "options") {
    title = "选择配牌方式";
    h = options.map((o, j) => btn("option:" + j, o.label)).join("");
  } else if (type === "chat") {
    title = "房间聊天";
    h =
      '<div id="log"></div><input id="msg" placeholder="输入消息" maxlength="80"><div class="buttons">' +
      btn("emoji", "赞", "check") +
      btn("send", "发送", "", "primary") +
      "</div>";
  } else if (type === "records") {
    title = "房间记录";
    h =
      "<p>观战 · " +
      (r.viewers.map(esc).join("、") || "暂无") +
      "</p>" +
      r.score.fails
        .map((x, i) => team(i) + "过 A 失败 " + x + " 次")
        .join(" / ") +
      (r.history
        .slice()
        .reverse()
        .map(
          (x) =>
            "<p>打 " +
            ranks[x.level] +
            " · " +
            x.order.map((j) => esc(x.names[j])).join(" → ") +
            "</p>",
        )
        .join("") || "<p>暂无已结算牌局</p>");
  }
  panel.innerHTML =
    "<header><h2>" +
    title +
    "</h2>" +
    tool("close", "关闭", "close") +
    "</header>" +
    h +
    '<output role="status"></output>';
  if (!panel.open) panel.showModal();
  if (type === "chat") updateChat();
  const input =
    type === "join" && !$("code").value
      ? $("code")
      : panel.querySelector("input");
  input?.focus();
  input?.select();
}
panel.onclose = () => (dialog = "");
panel.onkeydown = (e) => {
  if (e.key === "Enter" && !e.isComposing && e.target.matches("input"))
    $(dialog === "chat" ? "msg" : "code")
      .parentElement.closest("dialog")
      .querySelector(dialog === "chat" ? '[data-action="send"]' : "#enter")
      .click();
};
document.onchange = (e) => {
  const el = e.target,
    f = el.dataset.pref;
  if (f) {
    pref[f] =
      f === "motion"
        ? el.value === "true"
        : f === "rows"
          ? el.value
          : Number(el.value);
    theme();
    if (state) {
      layout();
      tick();
    }
  }
  if (["mode", "level"].includes(el.id))
    send("config", { mode: $("mode").value, level: +($("level")?.value || 0) });
};
document.onclick = async (e) => {
  const el = e.target.closest("button");
  if (!el) return;
  if (el.dataset.card && e.detail === 0) {
    pick([+el.dataset.card], selected);
    return;
  }
  const [t, x] = (el.dataset.action || "").split(":"),
    j = Number(x);
  if (t === "theme") {
    pref.theme = j;
    theme();
  } else if (t === "create") {
    if (!nick.value.trim()) {
      nick.focus();
      return note("请输入昵称");
    }
    busy(true);
    try {
      const res = await fetch("/api/create", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
      });
      const k = await res.text();
      if (!res.ok || !/^\d{6}$/.test(k)) throw Error();
      enter(k);
    } catch {
      busy(false);
      note("建房失败，请重试");
    }
  } else if (["settings", "join", "chat", "records", "credits"].includes(t))
    openPanel(t);
  else if (t === "close") panel.close();
  else if (t === "enter" || t === "watch") {
    if (!/^\d{6}$/.test($("code").value)) {
      panel.querySelector("output").textContent = "请输入六位房间号";
      return;
    }
    nick.value = $("joinName").value.trim();
    if (!nick.value) {
      panel.querySelector("output").textContent = "请输入昵称";
      $("joinName").focus();
      return;
    }
    enter($("code").value, t === "watch");
  } else if (t === "invite") {
    try {
      await navigator.clipboard.writeText(location.href);
      note("邀请链接已复制");
    } catch {
      prompt("复制邀请链接", location.href);
    }
  } else if (t === "rows") {
    pref.rows = room.querySelector(".hand").dataset.rows === "2" ? "1" : "2";
    theme();
    layout();
  } else if (t === "hint") {
    const list = hints(state.game);
    if (!list.length) return note("没有更大的牌");
    selected = list[hintIndex++ % list.length];
    refreshSelection();
  } else if (t === "clear") {
    selected = [];
    refreshSelection();
  } else if (t === "play" || t === "option") {
    if (panel.open) panel.close();
    send("play", { cards: selected, label: options[j]?.label });
  } else if (t === "send" || t === "emoji") {
    const text = t === "emoji" ? "👍" : $("msg").value.trim();
    if (text) send("chat", { text });
    if (t === "send") $("msg").value = "";
  } else if (t === "sit") send(t, { index: j });
  else if (t === "return") send(t, { card: selected[0] });
  else if (["pass", "ready", "leave"].includes(t)) send(t);
};
function effects(old) {
  if (!pref.motion) return;
  const prev = old?.game,
    g = state.game;
  if (!g) return;
  if (active() && (!prev || prev.turn < 0)) {
    room.querySelectorAll(".hand .card").forEach((el, i) =>
      el.animate(
        [
          { opacity: 0, translate: "0 40%" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 200, delay: i * 16, easing: "ease-out", fill: "backwards" },
      ),
    );
  }
  const played = room.querySelector(".played");
  if (played && prev && prev.last?.cards.join() !== g.last.cards.join()) {
    const delta = (g.last.seat - Math.max(0, state.me) + 4) % 4;
    const from = ["0 11vh", "14vw 0", "0 -11vh", "-14vw 0"][delta];
    played.animate(
      [
        { translate: from, scale: 0.78, opacity: 0 },
        { translate: "0 0", scale: 1, opacity: 1 },
      ],
      { duration: 220, easing: "ease-out" },
    );
    if (g.last.shape.tier >= 4) {
      const flash = document.createElement("div");
      flash.className = "blast";
      played.before(flash);
      flash.animate(
        [
          { scale: 0.6, opacity: 0 },
          { scale: 0.9, opacity: 1, offset: 0.32 },
          { scale: 1.35, opacity: 0 },
        ],
        { duration: 570, easing: "ease-out" },
      ).onfinish = () => flash.remove();
    }
  }
  if (prev?.last && prev.turn >= 0 && (!g.last || g.turn < 0)) {
    const ghost = document.createElement("div");
    ghost.className = "played collect";
    ghost.innerHTML = prev.last.cards.map((c) => Card(c, prev.level)).join("");
    room.querySelector(".arena").append(ghost);
    ghost.animate(
      [
        { scale: 1, opacity: 1 },
        { scale: 0.48, translate: "0 -10vh", opacity: 0 },
      ],
      { duration: 260, easing: "ease-in" },
    ).onfinish = () => ghost.remove();
  }
}
if (/^\d{6}$/.test(urlCode)) {
  if (localStorage["dt:" + urlCode] && nick.value) enter(urlCode);
  else openPanel("join");
}
