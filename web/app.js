const $ = (id) => document.getElementById(id);
const ranks = "2 3 4 5 6 7 8 9 10 J Q K A 小王 大王".split(" ");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (t, label, cls = "") =>
  '<button data-action="' + t + '" class="' + cls + '">' + label + "</button>";
let ws,
  state,
  key,
  retry = 0,
  timer,
  selected = [],
  options = [],
  message = "",
  noticeTimer;
function note(s) {
  $("notice").textContent = s;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").textContent = ""), 4000);
}
function send(t, data = {}) {
  if (ws?.readyState !== 1) return note("正在重连");
  ws.send(JSON.stringify({ t, v: state?.v, ...data }));
}
const name = $("nickname"),
  code = $("code");
name.value = localStorage.dtName || "";
code.value = new URLSearchParams(location.search).get("room") || "";
function enter(watch = false) {
  if (!name.value.trim() || !/^\d{6}$/.test(code.value))
    return note("请填写昵称和六位房间号");
  key = code.value;
  localStorage.dtName = name.value.trim();
  history.replaceState(null, "", "/?room=" + key);
  const idKey = "dt:" + key;
  const id = (localStorage[idKey] ??= Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join(""));
  function connect() {
    clearTimeout(timer);
    $("status").textContent = "连接中…";
    const socket = (ws = new WebSocket(
      location.origin.replace(/^http/, "ws") + "/ws/" + key,
    ));
    const deadline = setTimeout(() => {
      if (socket === ws && socket.readyState === 0) socket.close();
    }, 10000);
    socket.addEventListener("open", () => clearTimeout(deadline));
    socket.onopen = () => {
      if (socket === ws) send("join", { name: name.value, id, watch });
    };
    socket.onmessage = (e) => {
      if (socket !== ws) return;
      const data = JSON.parse(e.data);
      if (data.error) return note(data.error);
      if (data.options) {
        options = data.options;
        selected = data.cards;
      } else {
        if (data.v !== state?.v) {
          selected = [];
          options = [];
        }
        state = data;
        retry = 0;
        $("home").hidden = true;
        $("status").textContent = "已连接 · " + key;
      }
      draw();
    };
    socket.onclose = (e) => {
      if (socket !== ws) return;
      if (e.code >= 4000) {
        $("home").hidden = false;
        $("room").innerHTML = "";
        state = null;
        $("status").textContent = e.reason;
        if (e.code === 4000) {
          history.replaceState(null, "", "/");
          code.value = "";
        }
        return;
      }
      $("status").textContent = "掉线，正在重连…";
      timer = setTimeout(connect, Math.min(8000, 400 * 2 ** retry++));
    };
  }
  connect();
}
$("join").onclick = () => enter();
$("watch").onclick = () => enter(true);
$("create").onclick = async () => {
  if (!name.value.trim()) return note("请输入昵称");
  try {
    const res = await fetch("/api/create", { method: "POST" });
    if (!res.ok) throw Error();
    code.value = await res.text();
    enter();
  } catch {
    note("建房失败，请重试");
  }
};
if (localStorage["dt:" + code.value] && name.value) enter();
// Reconnect after a sleeping phone resumes even when its old TCP socket looks open.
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
function card(c, click = false, allowed = []) {
  const x = c % 54,
    r = x >= 52 ? x - 39 : Math.floor(x / 4),
    s = x % 4;
  const label = ranks[r] + (x >= 52 ? "" : "♠♥♣♦"[s]);
  const wild = r === state.game.level && s === 1;
  const cls =
    "card " +
    ((x < 52 && s % 2) || x === 53 ? "red " : "") +
    (selected.includes(c) ? "up " : "") +
    (allowed.includes(c) ? "allowed " : "");
  return click
    ? btn("pick:" + c, label + (wild ? "配" : ""), cls)
    : '<b class="' + cls + '">' + label + "</b>";
}
function draw() {
  const r = state,
    g = r.game,
    i = r.me,
    playing = g && g.turn !== -1,
    pending = playing && g.tribute.some((t) => t.back === undefined);
  const who = (j) => esc(r.players[j]?.name || "座位" + (j + 1));
  const team = (j) => (j % 2 ? "橙队" : "青队");
  const focus = document.activeElement.id === "msg";
  let h =
    "<nav><strong>房间 " +
    key +
    "</strong>" +
    btn("invite", "复制邀请") +
    btn("leave", "离开") +
    "</nav>";
  if (!g && i === r.host) {
    h +=
      '<p><select id="mode"><option value="match">完整升级</option><option value="single" ' +
      (r.mode === "single" ? "selected" : "") +
      '>单局</option></select><select id="level" ' +
      (r.mode === "match" ? "disabled" : "") +
      ">" +
      ranks
        .slice(0, 13)
        .map(
          (x, j) =>
            '<option value="' +
            j +
            '" ' +
            (j === r.level ? "selected" : "") +
            ">打 " +
            x +
            "</option>",
        )
        .join("") +
      "</select></p>";
  }
  h +=
    "<p>" +
    (r.mode === "single"
      ? "单局"
      : "升级 · " +
        r.score.levels
          .map(
            (l, j) =>
              team(j) +
              " " +
              ranks[l] +
              " (过 A 失败 " +
              r.score.fails[j] +
              ")",
          )
          .join(" / ")) +
    "　 本副打 " +
    ranks[g?.level ?? r.level] +
    "</p>";
  h +=
    '<div class="grid">' +
    r.players
      .map(
        (p, j) =>
          '<section class="' +
          (playing && !pending && j === g.turn ? "turn" : "") +
          '"><small>' +
          team(j) +
          " · " +
          (j + 1) +
          "号 " +
          (r.host === j ? "房主" : "") +
          "</small><h3>" +
          (p ? who(j) + (j === i ? "（我）" : "") : "空位") +
          "</h3>" +
          (p
            ? !p.online
              ? "离线"
              : !playing
                ? p.ready
                  ? "已准备"
                  : "等待准备"
                : g.order.includes(j)
                  ? "已出完"
                  : (g.passes.includes(j) ? "不出 " : "") +
                    (g.remaining[j] === null
                      ? ""
                      : "余 " + g.remaining[j] + " 张")
            : btn("sit:" + j, "入座")) +
          "</section>",
      )
      .join("") +
    "</div>";
  if (!playing) {
    if (g) {
      const last = r.history.at(-1);
      h +=
        "<h3>本副结束 · " +
        team(last.order[0]) +
        "获胜</h3><p>" +
        last.order.map((j) => esc(last.names[j])).join(" → ") +
        "</p>";
      if (r.score.champ != null)
        h += "<h3>" + team(r.score.champ) + "过 A 成功</h3>";
    }
    if (i >= 0)
      h +=
        btn(
          "ready",
          r.players[i].ready ? "取消准备" : g ? "准备下一副" : "准备",
          "primary",
        ) + " 四人在线且准备后自动发牌";
  } else {
    h += "<section>";
    if (pending)
      h +=
        "<p>等待还贡 · " +
        g.tribute
          .map(
            (t) =>
              who(t.from) +
              " → " +
              who(t.to) +
              " " +
              card(t.give) +
              (t.back == null ? "" : " 已还"),
          )
          .join(" / ") +
        "</p>";
    else
      h +=
        "<h3>" +
        who(g.turn) +
        " 出牌 · " +
        (g.note || "跟牌") +
        "</h3>" +
        (g.last
          ? who(g.last.seat) +
            " " +
            g.last.shape.label +
            " " +
            g.last.cards.map((c) => card(c)).join("")
          : "");
    if (i >= 0) {
      h +=
        '<div class="hand">' +
        g.hand.map((c) => card(c, true, g.allowed)).join("") +
        "</div>";
      if (pending && g.allowed.length)
        h += btn("return", "选一张高亮牌还贡", "primary");
      if (!pending && g.turn === i) {
        if (g.last) h += btn("pass", "不出");
        h +=
          btn("clear", "清空") +
          btn("play", "出牌", "primary") +
          options.map((o, j) => btn("option:" + j, o.label)).join("");
      }
    }
    h += "</section>";
  }
  h +=
    "<p>观战 " +
    r.viewers.length +
    "　" +
    r.viewers.map(esc).join(" / ") +
    "</p><section>" +
    r.chat
      .slice(-4)
      .map((c) => "<div>" + esc(c) + "</div>")
      .join("") +
    '<input id="msg" maxlength="80" placeholder="房间聊天" value="' +
    esc(message) +
    '">' +
    btn("chat", "发送") +
    btn("emoji", "👍") +
    "</section>";
  if (r.history.length)
    h +=
      "<details><summary>房间战绩 · " +
      r.history.length +
      " 副</summary>" +
      r.history
        .map(
          (x) =>
            "<p>打 " +
            ranks[x.level] +
            " · " +
            x.order.map((j) => esc(x.names[j])).join(" → ") +
            "</p>",
        )
        .join("") +
      "</details>";
  $("room").innerHTML = h;
  if (focus) $("msg").focus();
}
$("room").oninput = (e) => {
  if (e.target.id === "msg") message = e.target.value;
};
$("room").onchange = (e) => {
  if (["level", "mode"].includes(e.target.id))
    send("config", { mode: $("mode").value, level: Number($("level").value) });
};
$("room").onkeydown = (e) => {
  if (e.target.id === "msg" && e.key === "Enter" && !e.isComposing) chat();
};
function chat() {
  send("chat", { text: message });
  message = "";
  $("msg").value = "";
}
$("room").onclick = async (e) => {
  const a = e.target.dataset.action;
  if (!a) return;
  const [t, x] = a.split(":"),
    j = Number(x);
  if (t === "invite") {
    try {
      await navigator.clipboard.writeText(location.href);
      note("邀请链接已复制");
    } catch {
      prompt("复制邀请链接", location.href);
    }
  } else if (t === "pick") {
    options = [];
    selected = selected.includes(j)
      ? selected.filter((v) => v !== j)
      : [...selected, j];
    draw();
  } else if (t === "clear") {
    selected = [];
    options = [];
    draw();
  } else if (t === "play" || t === "option")
    send("play", { cards: selected, label: options[j]?.label });
  else if (t === "sit") send(t, { index: j });
  else if (t === "return") {
    if (selected.length !== 1) return note("选择一张还贡");
    send(t, { card: selected[0] });
  } else if (t === "chat") chat();
  else if (t === "emoji") send("chat", { text: "👍" });
  else send(t);
};
