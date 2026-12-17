(function () {
  "use strict";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var desktop = $("#desktop");
  var layer = $("#windows");
  var tasksEl = $("#tasks");
  var TB = 40;

  function icon(id, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 32 32" aria-hidden="true"><use href="#i-' + id + '"/></svg>';
  }
  function svg24(id, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-' + id + '"/></svg>';
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* =======================================================================
     wallpapers
     ======================================================================= */
  var WALLS = [
    { id: "aero", name: "Frutiger Aero", url: "wall-aero.svg" },
    { id: "hills", name: "Луга", url: "wall-hills.svg" },
    { id: "aqua", name: "Аква", url: "wall-aqua.svg" },
    { id: "sunset", name: "Закат", url: "wall-sunset.svg" }
  ];
  var state = {
    z: 20,
    wins: new Map(),
    active: null,
    cascade: 0,
    wall: "aero",
    booted: false
  };

  function setWall(id, save) {
    var w = WALLS.filter(function (x) { return x.id === id; })[0] || WALLS[0];
    state.wall = w.id;
    desktop.style.backgroundImage =
      'radial-gradient(900px 520px at 78% 4%, rgba(255,255,255,.2), transparent 66%),' +
      'radial-gradient(1100px 640px at 4% 100%, rgba(2,28,52,.34), transparent 72%),' +
      'url("' + w.url + '")';
    desktop.style.backgroundSize = "cover";
    desktop.style.backgroundPosition = "center";
    if (save) {
      try { localStorage.setItem("win7-wall", w.id); } catch (e) {}
    }
  }
  try {
    var savedWall = localStorage.getItem("win7-wall");
    if (savedWall && WALLS.some(function (w) { return w.id === savedWall; })) state.wall = savedWall;
  } catch (e) {}
  setWall(state.wall, false);

  /* =======================================================================
     clock
     ======================================================================= */
  var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  var DAY = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function updateClocks() {
    var d = new Date();
    var time = pad(d.getHours()) + ":" + pad(d.getMinutes());
    $("#clockTime").textContent = time;
    $("#clockDate").textContent = pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear();
    $("#gTime").textContent = time;
    $("#gDate").textContent = DAY[d.getDay()] + ", " + d.getDate() + " " + MON[d.getMonth()];

    var h = d.getHours() % 12, m = d.getMinutes(), s = d.getSeconds();
    var hDeg = h * 30 + m * 0.5;
    var mDeg = m * 6 + s * 0.1;
    var sDeg = s * 6;
    $("#clHour").setAttribute("transform", "rotate(" + hDeg + " 64 64)");
    $("#clMin").setAttribute("transform", "rotate(" + mDeg + " 64 64)");
    $("#clSec").setAttribute("transform", "rotate(" + sDeg + " 64 64)");
  }

  (function ticks() {
    var g = $("#clTicks");
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      var long = i % 3 === 0;
      var r1 = long ? 44 : 47, r2 = 50;
      var x1 = 64 + Math.sin(a) * r1, y1 = 64 - Math.cos(a) * r1;
      var x2 = 64 + Math.sin(a) * r2, y2 = 64 - Math.cos(a) * r2;
      var ln = document.createElementNS("http://www.w3.org/2000/svg", "line");
      ln.setAttribute("x1", x1.toFixed(2)); ln.setAttribute("y1", y1.toFixed(2));
      ln.setAttribute("x2", x2.toFixed(2)); ln.setAttribute("y2", y2.toFixed(2));
      if (!long) ln.setAttribute("stroke-opacity", ".45");
      g.appendChild(ln);
    }
  })();

  updateClocks();
  setInterval(updateClocks, 1000);

  /* =======================================================================
     windows
     ======================================================================= */
  var APPS = {};
  var drag = null;
  var snapSide = null;

  function layerSize() {
    return { w: layer.clientWidth, h: layer.clientHeight };
  }

  function openApp(id, arg) {
    var app = APPS[id];
    if (!app) return null;

    var existing = state.wins.get(id);
    if (existing) {
      restoreWin(existing);
      if (arg && app.update) app.update(existing, arg);
      return existing;
    }

    var size = layerSize();
    var mobile = size.w < 700;
    var w = mobile ? size.w - 8 : Math.min(app.w || 720, size.w - 24);
    var h = mobile ? size.h - 8 : Math.min(app.h || 480, size.h - 24);
    var n = state.cascade++ % 7;
    var left = mobile ? 4 : clamp(70 + n * 28, 8, Math.max(8, size.w - w - 8));
    var top = mobile ? 4 : clamp(34 + n * 26, 6, Math.max(6, size.h - h - 8));

    var el = document.createElement("section");
    el.className = "win opening";
    el.style.left = left + "px";
    el.style.top = top + "px";
    el.style.width = w + "px";
    el.style.height = h + "px";
    el.innerHTML =
      '<div class="tb">' + icon(app.icon, "tb-ic") +
        '<span class="tb-title">' + esc(app.title) + "</span>" +
        '<div class="tb-btns">' +
          '<button class="tb-btn" data-act="min" title="Свернуть" aria-label="Свернуть">' + svg24("min") + "</button>" +
          '<button class="tb-btn" data-act="max" title="Развернуть" aria-label="Развернуть">' + svg24("max") + "</button>" +
          '<button class="tb-btn close" data-act="close" title="Закрыть" aria-label="Закрыть">' + svg24("close") + "</button>" +
        "</div>" +
      "</div>" +
      '<div class="body"></div>' +
      '<div class="rs"></div>';

    layer.appendChild(el);
    setTimeout(function () { el.classList.remove("opening"); }, 200);

    var win = {
      id: id, el: el, app: app, task: null, min: false, max: false, snap: null,
      prev: null, onClose: null, state: {}
    };

    var body = $(".body", el);
    try { app.build(body, win, arg || {}); }
    catch (err) { body.innerHTML = '<div class="empty">Не удалось открыть приложение.</div>'; }

    el.addEventListener("pointerdown", function () { focusWin(win); }, true);

    $$(".tb-btns .tb-btn", el).forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        var act = b.getAttribute("data-act");
        if (act === "min") minimizeWin(win);
        else if (act === "max") toggleMax(win);
        else closeWin(win);
      });
    });

    var tb = $(".tb", el);
    tb.addEventListener("pointerdown", function (e) {
      if (e.target.closest("button")) return;
      startDrag(win, e);
    });
    tb.addEventListener("dblclick", function (e) {
      if (e.target.closest("button")) return;
      toggleMax(win);
    });
    var rs = $(".rs", el);
    rs.addEventListener("pointerdown", function (e) { startResize(win, e); });

    var task = document.createElement("button");
    task.className = "tbtn";
    task.title = app.title;
    task.innerHTML = icon(app.icon) + '<span class="lbl">' + esc(app.title) + "</span>";
    task.addEventListener("click", function () {
      if (win.min) restoreWin(win);
      else if (state.active === win) minimizeWin(win);
      else focusWin(win);
    });
    task.addEventListener("contextmenu", function (e) {
      e.preventDefault();
      menuAt(e.clientX - 40, e.clientY - 92, [
        { label: "Восстановить", icon: "restore", action: function () { restoreWin(win); } },
        { label: "Свернуть", icon: "min", action: function () { minimizeWin(win); } },
        { sep: true },
        { label: "Закрыть", icon: "close", action: function () { closeWin(win); } }
      ]);
    });
    tasksEl.appendChild(task);
    win.task = task;

    state.wins.set(id, win);
    focusWin(win);
    return win;
  }

  function focusWin(win) {
    if (!win || state.active === win) return;
    state.active = win;
    win.el.style.zIndex = ++state.z;
    state.wins.forEach(function (w) {
      w.el.classList.toggle("inactive", w !== win);
      if (w.task) w.task.classList.toggle("active", w === win);
    });
    if (win.min) restoreWin(win);
  }

  function minimizeWin(win) {
    win.min = true;
    win.el.classList.add("minimized");
    if (win.task) win.task.classList.remove("active");
    if (state.active === win) state.active = null;
  }

  function restoreWin(win) {
    win.min = false;
    win.el.classList.remove("minimized");
    focusWin(win);
  }

  function closeWin(win) {
    if (!win) return;
    if (win.onClose) win.onClose();
    win.el.classList.add("closing");
    var el = win.el;
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 150);
    if (win.task && win.task.parentNode) win.task.parentNode.removeChild(win.task);
    state.wins.delete(win.id);
    if (state.active === win) state.active = null;
  }

  function maximizeWin(win) {
    if (!win.prev) {
      win.prev = {
        left: win.el.style.left, top: win.el.style.top,
        width: win.el.style.width, height: win.el.style.height
      };
    }
    win.el.classList.remove("snapped");
    win.el.classList.add("max");
    win.el.style.left = "0px";
    win.el.style.top = "0px";
    win.el.style.width = "100%";
    win.el.style.height = "100%";
    win.max = true;
    win.snap = null;
    updateMaxIcon(win);
  }

  function unmaximizeWin(win) {
    win.el.classList.remove("max");
    win.el.classList.remove("snapped");
    win.max = false;
    win.snap = null;
    if (win.prev) {
      win.el.style.left = win.prev.left;
      win.el.style.top = win.prev.top;
      win.el.style.width = win.prev.width;
      win.el.style.height = win.prev.height;
    }
    win.prev = null;
    updateMaxIcon(win);
  }

  function toggleMax(win) {
    if (win.max || win.snap) unmaximizeWin(win);
    else maximizeWin(win);
  }

  function updateMaxIcon(win) {
    var b = $('.tb-btns .tb-btn[data-act="max"]', win.el);
    if (!b) return;
    b.innerHTML = svg24(win.max || win.snap ? "restore" : "max");
    b.title = win.max || win.snap ? "Восстановить" : "Развернуть";
  }

  function startDrag(win, e) {
    if (e.button !== 0) return;
    if (win.max || win.snap) {
      var ratio = (e.clientX - win.el.offsetLeft) / win.el.offsetWidth;
      unmaximizeWin(win);
      win.el.style.left = clamp(e.clientX - win.el.offsetWidth * clamp(ratio, .1, .9), 0, layer.clientWidth - win.el.offsetWidth) + "px";
      win.el.style.top = "8px";
    }
    var rect = win.el.getBoundingClientRect();
    drag = {
      win: win, mode: "move",
      dx: e.clientX - rect.left, dy: e.clientY - rect.top,
      w: rect.width, h: rect.height
    };
    e.preventDefault();
    document.body.style.cursor = "default";
  }

  function startResize(win, e) {
    if (e.button !== 0) return;
    if (win.max) return;
    var rect = win.el.getBoundingClientRect();
    drag = { win: win, mode: "resize", x: e.clientX, y: e.clientY, w: rect.width, h: rect.height };
    e.preventDefault();
    e.stopPropagation();
  }

  document.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var win = drag.win;
    if (drag.mode === "move") {
      var size = layerSize();
      var left = clamp(e.clientX - drag.dx, -win.el.offsetWidth + 80, size.w - 60);
      var top = clamp(e.clientY - drag.dy, 0, size.h - 32);
      win.el.style.left = left + "px";
      win.el.style.top = top + "px";
      var side = null;
      if (e.clientY <= 4) side = "top";
      else if (e.clientX <= 4) side = "left";
      else if (e.clientX >= size.w - 4) side = "right";
      showSnap(side);
    } else if (drag.mode === "resize") {
      var size2 = layerSize();
      var w = clamp(drag.w + (e.clientX - drag.x), 300, size2.w - win.el.offsetLeft);
      var h = clamp(drag.h + (e.clientY - drag.y), 160, size2.h - win.el.offsetTop);
      win.el.style.width = w + "px";
      win.el.style.height = h + "px";
    }
  });

  document.addEventListener("pointerup", function () {
    if (!drag) return;
    var win = drag.win;
    var wasMove = drag.mode === "move";
    drag = null;
    if (wasMove) {
      if (snapSide === "top") { maximizeWin(win); }
      else if (snapSide === "left" || snapSide === "right") { applySnap(win, snapSide); }
    }
    showSnap(null);
  });

  function showSnap(side) {
    snapSide = side;
    var s = $("#snap");
    if (!side) { s.classList.remove("show"); return; }
    var size = layerSize();
    s.classList.add("show");
    if (side === "top") {
      s.style.left = "0px"; s.style.top = "0px";
      s.style.width = size.w + "px"; s.style.height = size.h + "px";
    } else {
      s.style.left = side === "left" ? "0px" : size.w / 2 + "px";
      s.style.top = "0px";
      s.style.width = size.w / 2 + "px";
      s.style.height = size.h + "px";
    }
  }

  function applySnap(win, side) {
    var size = layerSize();
    if (!win.prev) {
      win.prev = {
        left: win.el.style.left, top: win.el.style.top,
        width: win.el.style.width, height: win.el.style.height
      };
    }
    win.el.classList.add("snapped");
    win.el.classList.remove("max");
    win.max = false;
    win.snap = side;
    win.el.style.left = side === "left" ? "0px" : size.w / 2 + "px";
    win.el.style.top = "0px";
    win.el.style.width = size.w / 2 + "px";
    win.el.style.height = size.h + "px";
    updateMaxIcon(win);
  }

  /* =======================================================================
     dialogs
     ======================================================================= */
  function dialog(opts) {
    var ov = $("#overlay");
    $("#dlgTitle").textContent = opts.title || "Windows";
    $("#dlgIcon").innerHTML = '<use href="#i-' + (opts.icon || "info") + '"/>';
    $("#dlgText").innerHTML = opts.html || esc(opts.text || "");
    var foot = $("#dlgFoot");
    foot.innerHTML = "";
    (opts.buttons || [{ label: "ОК", primary: true }]).forEach(function (b) {
      var btn = document.createElement("button");
      btn.className = "btn" + (b.primary ? " primary" : "");
      btn.textContent = b.label;
      btn.addEventListener("click", function () {
        ov.classList.remove("open");
        if (b.action) b.action();
      });
      foot.appendChild(btn);
    });
    ov.classList.add("open");
  }
  $("#dlgX").addEventListener("click", function () { $("#overlay").classList.remove("open"); });
  $("#overlay").addEventListener("click", function (e) {
    if (e.target === $("#overlay")) $("#overlay").classList.remove("open");
  });

  /* =======================================================================
     context menu
     ======================================================================= */
  var ctx = $("#ctxmenu");
  function menuAt(x, y, items) {
    ctx.innerHTML = "";
    items.forEach(function (it) {
      if (it.sep) {
        var d = document.createElement("div");
        d.className = "csep";
        ctx.appendChild(d);
        return;
      }
      var b = document.createElement("button");
      b.innerHTML = (it.icon ? svg24(it.icon) : "") + "<span>" + esc(it.label) + "</span>";
      b.addEventListener("click", function () {
        hideCtx();
        if (it.action) it.action();
      });
      ctx.appendChild(b);
    });
    ctx.classList.add("open");
    var size = { w: ctx.offsetWidth, h: ctx.offsetHeight };
    ctx.style.left = clamp(x, 4, window.innerWidth - size.w - 6) + "px";
    ctx.style.top = clamp(y, 4, window.innerHeight - size.h - 6) + "px";
  }
  function hideCtx() { ctx.classList.remove("open"); }

  document.addEventListener("pointerdown", function (e) {
    if (!ctx.contains(e.target)) hideCtx();
  });

  /* =======================================================================
     desktop icons
     ======================================================================= */
  var DESKTOP_ICONS = [
    { app: "computer", name: "Компьютер" },
    { app: "recycle", name: "Корзина" },
    { app: "setup", name: "SoundTwsWin" },
    { app: "notepad", name: "Блокнот" },
    { app: "calc", name: "Калькулятор" },
    { app: "paint", name: "Paint" },
    { app: "cmd", name: "Командная строка" },
    { app: "control", name: "Панель управления" },
    { href: "https://tprimeluc.github.io/murzila-site/player/", icon: "music", name: "Murzila Music" },
    { href: "https://tprimeluc.github.io/os/", icon: "flag", name: "Скачать ОС" },
    { href: "https://tprimeluc.github.io/SoundTwsWin/download/", icon: "download", name: "Скачать SoundTwsWin" }
  ];

  function renderIcons() {
    var host = $("#icons");
    host.innerHTML = "";
    DESKTOP_ICONS.forEach(function (it) {
      var d = document.createElement("div");
      d.className = "dicon";
      d.setAttribute("role", "listitem");
      d.tabIndex = 0;
      d.innerHTML = icon(it.icon || it.app) + "<span>" + esc(it.name) + "</span>";
      d.addEventListener("click", function (e) {
        e.stopPropagation ? e.stopPropagation() : null;
        selectIcon(d);
      });
      d.addEventListener("dblclick", function () {
        if (it.href) window.open(it.href, "_blank", "noopener");
        else openApp(it.app);
      });
      d.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          if (it.href) window.open(it.href, "_blank", "noopener");
          else openApp(it.app);
        }
      });
      host.appendChild(d);
    });
  }

  function selectIcon(sel) {
    $$(".dicon").forEach(function (d) { d.classList.toggle("sel", d === sel); });
  }

  renderIcons();

  /* desktop background click / context menu */
  desktop.addEventListener("pointerdown", function (e) {
    if (e.target === desktop || e.target.id === "icons" || e.target.id === "snap") {
      selectIcon(null);
      hideCtx();
      closeStart();
    }
  });
  desktop.addEventListener("contextmenu", function (e) {
    if (e.target.closest(".win") || e.target.closest("#taskbar") || e.target.closest("#startmenu")) return;
    e.preventDefault();
    selectIcon(null);
    menuAt(e.clientX, e.clientY, [
      { label: "Обновить", icon: "restart", action: refreshDesktop },
      { sep: true },
      { label: "Персонализация", icon: "control", action: function () { openApp("control"); } },
      { label: "Гаджеты", icon: "clock", action: function () { toggleGadgets(); } },
      { sep: true },
      { label: "Свойства системы", icon: "info", action: function () { openApp("props"); } }
    ]);
  });

  function refreshDesktop() {
    var host = $("#icons");
    host.style.opacity = ".35";
    setTimeout(function () { host.style.opacity = "1"; }, 160);
  }

  function toggleGadgets() {
    var g = $("#gadgets");
    g.style.display = g.style.display === "none" ? "" : "none";
  }

  /* =======================================================================
     start menu
     ======================================================================= */
  var startMenu = $("#startmenu");
  var startOrb = $("#startOrb");
  var startOpen = false;

  var START_ITEMS = [
    { app: "computer", name: "Компьютер" },
    { app: "notepad", name: "Блокнот" },
    { app: "calc", name: "Калькулятор" },
    { app: "paint", name: "Paint" },
    { app: "cmd", name: "Командная строка" },
    { app: "control", name: "Панель управления" },
    { app: "setup", name: "Установка SoundTwsWin" },
    { app: "props", name: "Сведения о системе" }
  ];
  var START_ALL = START_ITEMS.concat([
    { href: "https://tprimeluc.github.io/", icon: "globe", name: "Главный сайт" },
    { href: "https://tprimeluc.github.io/murzila-site/player/", icon: "music", name: "Murzila Music" },
    { href: "https://tprimeluc.github.io/murzila-site/accounts/", icon: "user", name: "Murzila Accounts" },
    { href: "https://tprimeluc.github.io/murzila-fs/", icon: "file", name: "Murzila FS" },
    { href: "https://tprimeluc.github.io/os/", icon: "flag", name: "Скачать ОС" },
    { href: "https://tprimeluc.github.io/SoundTwsWin/download/", icon: "download", name: "Скачать SoundTwsWin" }
  ]);

  function startItem(it) {
    var b = document.createElement("button");
    b.className = "sm-item";
    b.innerHTML = icon(it.icon || it.app) + "<span>" + esc(it.name) + "</span>";
    b.addEventListener("click", function () {
      closeStart();
      if (it.href) window.open(it.href, "_blank", "noopener");
      else openApp(it.app);
    });
    return b;
  }

  (function buildStart() {
    var host = $("#smProgs");
    START_ITEMS.slice(0, 8).forEach(function (it) { host.appendChild(startItem(it)); });
    var all = $("#smAll");
    START_ALL.forEach(function (it) { all.appendChild(startItem(it)); });

    $$("#startmenu [data-open]").forEach(function (b) {
      b.addEventListener("click", function () {
        closeStart();
        openApp(b.getAttribute("data-open"));
      });
    });
    $$("#startmenu [data-href]").forEach(function (b) {
      b.addEventListener("click", function () {
        closeStart();
        window.open(b.getAttribute("data-href"), "_blank", "noopener");
      });
    });

    $("#smMore").addEventListener("click", function () {
      var open = $("#smAll").style.display === "none";
      $("#smAll").style.display = open ? "block" : "none";
      this.classList.toggle("open", open);
      if (open) $("#smProgs").style.display = "none";
      else $("#smProgs").style.display = "";
    });

    $("#smSearch").addEventListener("input", function () {
      var q = this.value.toLowerCase().trim();
      var all = $("#smAll");
      all.style.display = q ? "block" : "none";
      $("#smProgs").style.display = q ? "none" : "";
      $$(".sm-item", all).forEach(function (b) {
        b.style.display = b.textContent.toLowerCase().indexOf(q) >= 0 ? "" : "none";
      });
    });

    $("#smSearch").addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        var first = $$(".sm-item", $("#smAll")).filter(function (b) { return b.style.display !== "none"; })[0];
        if (first) first.click();
      }
    });

    $("#smPower").addEventListener("click", function (e) {
      e.stopPropagation();
      var r = this.getBoundingClientRect();
      menuAt(r.right - 190, r.top - 122, [
        { label: "Завершение работы", icon: "power", action: function () { shutdown("off"); } },
        { label: "Перезагрузка", icon: "restart", action: function () { shutdown("restart"); } },
        { label: "Сон", icon: "sleep", action: function () { shutdown("sleep"); } },
        { label: "Выход из системы", icon: "user", action: function () { shutdown("off"); } }
      ]);
    });
  })();

  function openStart() {
    startOpen = true;
    startMenu.classList.add("open");
    startOrb.classList.add("open");
    startOrb.setAttribute("aria-expanded", "true");
    $("#smSearch").value = "";
    $("#smAll").style.display = "none";
    $("#smProgs").style.display = "";
    $("#smMore").classList.remove("open");
    setTimeout(function () { $("#smSearch").focus(); }, 30);
  }
  function closeStart() {
    startOpen = false;
    startMenu.classList.remove("open");
    startOrb.classList.remove("open");
    startOrb.setAttribute("aria-expanded", "false");
  }
  startOrb.addEventListener("click", function (e) {
    e.stopPropagation();
    if (startOpen) closeStart();
    else openStart();
  });
  document.addEventListener("pointerdown", function (e) {
    if (startOpen && !startMenu.contains(e.target) && !startOrb.contains(e.target) && !ctx.contains(e.target)) closeStart();
  });

  /* =======================================================================
     taskbar extras
     ======================================================================= */
  var deskToggle = false;
  $("#showdesk").addEventListener("click", function () {
    var wins = Array.from(state.wins.values());
    if (!deskToggle) {
      wins.forEach(function (w) { if (!w.min) { w.hiddenByDesk = true; minimizeWin(w); } });
      deskToggle = true;
    } else {
      wins.forEach(function (w) { if (w.hiddenByDesk) { w.hiddenByDesk = false; restoreWin(w); } });
      deskToggle = false;
    }
  });

  $("#trayVol").addEventListener("click", function () {
    dialog({
      title: "Громкость",
      icon: "volume",
      html: '<div style="min-width:240px"><div style="margin-bottom:6px">Динамики (Realtek High Definition Audio)</div>' +
        '<input type="range" min="0" max="100" value="72" style="width:100%" id="volRange">' +
        '<div style="text-align:right;color:#5c7284" id="volVal">72%</div></div>',
      buttons: [{ label: "Закрыть", primary: true }]
    });
    var r = $("#volRange");
    if (r) r.addEventListener("input", function () { $("#volVal").textContent = r.value + "%"; });
  });
  $("#trayNet").addEventListener("click", function () {
    dialog({
      title: "Сеть",
      icon: "net",
      html: "<b>murzila.local</b><br>Подключено к интернету<br><br>Скорость: 100 Мбит/с<br>IPv4: 192.168.1.58",
      buttons: [{ label: "ОК", primary: true }]
    });
  });
  $("#trayLang").addEventListener("click", function () {
    this.textContent = this.textContent === "RU" ? "EN" : "RU";
    this.title = "Раскладка: " + this.textContent;
  });

  function calendarHtml(d) {
    var y = d.getFullYear(), m = d.getMonth();
    var start = (new Date(y, m, 1).getDay() + 6) % 7;
    var days = new Date(y, m + 1, 0).getDate();
    var cells = [];
    for (var i = 0; i < start; i++) cells.push(null);
    for (var day = 1; day <= days; day++) cells.push(day);
    while (cells.length % 7) cells.push(null);

    var html = '<div style="min-width:252px">' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:7px">' +
        '<b style="font-size:14px;color:#144266">' + MON[m].charAt(0).toUpperCase() + MON[m].slice(1) + " " + y + "</b>" +
        '<span style="font-size:19px;font-weight:300;color:#144266">' + pad(d.getHours()) + ":" + pad(d.getMinutes()) + "</span>" +
      "</div>" +
      '<table style="border-collapse:collapse;font-size:11.5px;text-align:center;width:100%"><tr>';
    ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].forEach(function (w) {
      html += '<th style="padding:2px;color:#6c7f90;font-weight:600">' + w + "</th>";
    });
    html += "</tr>";
    for (var r = 0; r < cells.length; r += 7) {
      html += "<tr>";
      for (var c = 0; c < 7; c++) {
        var n = cells[r + c];
        if (!n) { html += "<td></td>"; continue; }
        var today = n === d.getDate();
        html += '<td style="padding:3px 0;' +
          (today ? "color:#fff;background:#2f7fd1;border-radius:3px;font-weight:700" : "color:#20384d") +
          '">' + n + "</td>";
      }
      html += "</tr>";
    }
    return html + "</table></div>";
  }

  $("#clock").addEventListener("click", function (e) {
    e.stopPropagation();
    dialog({
      title: "Дата и время",
      icon: "clock",
      html: calendarHtml(new Date()),
      buttons: [{ label: "Закрыть", primary: true }]
    });
  });

  /* =======================================================================
     shutdown / boot
     ======================================================================= */
  function shutdown(kind) {
    closeStart();
    hideCtx();
    var sd = $("#shutdown");
    sd.classList.add("show");
    sd.classList.remove("off");
    $("#sdMsg").textContent = kind === "restart" ? "Перезагрузка…" :
      kind === "sleep" ? "Переход в спящий режим…" : "Завершение работы…";

    setTimeout(function () {
      if (kind === "restart") {
        sd.classList.remove("show");
        restartSystem();
      } else if (kind === "sleep") {
        $("#sdMsg").textContent = "Спящий режим";
        sd.classList.add("off");
      } else {
        sd.classList.add("off");
      }
    }, 1900);
  }

  function restartSystem() {
    Array.from(state.wins.values()).forEach(function (w) { closeWin(w); });
    state.cascade = 0;
    boot();
  }

  $("#powerOn").addEventListener("click", function () {
    $("#shutdown").classList.remove("show", "off");
    restartSystem();
  });

  function boot() {
    var b = $("#boot");
    b.classList.remove("hide");
    b.style.display = "flex";
    setTimeout(function () {
      b.classList.add("hide");
      setTimeout(function () { b.style.display = "none"; }, 520);
      state.booted = true;
    }, 2300);
  }
  $("#boot").addEventListener("click", function () {
    this.classList.add("hide");
    var b = this;
    setTimeout(function () { b.style.display = "none"; }, 300);
    state.booted = true;
  });

  /* =======================================================================
     app: explorer
     ======================================================================= */
  var README = [
    "SoundTwsWin 1.1.0",
    "",
    "Один источник звука на 2-6 устройств одновременно.",
    "Захват системного звука (loopback) или микрофона,",
    "своя громкость и задержка на каждый выход.",
    "",
    "Требования: Windows 10/11 x64, .NET 10 Desktop Runtime.",
    "Сайт: https://tprimeluc.github.io/SoundTwsWin/download/",
    "",
    "Горячие клавиши в приложении:",
    "  Space — соединить / разъединить",
    "  Проверка звука — короткий сигнал на каждый выход",
    "",
    "Настройки: %APPDATA%\\SoundTwsWin\\settings.json"
  ].join("\n");

  var FS = {
    computer: {
      title: "Компьютер",
      items: [
        { name: "Локальный диск (C:)", icon: "drive", go: "c" },
        { name: "DATA (D:)", icon: "drive", go: "d" },
        { name: "SoundTwsWin", icon: "folder", go: "c/soundtws" },
        { name: "Сеть", icon: "net", go: "net" }
      ]
    },
    c: {
      title: "Локальный диск (C:)",
      items: [
        { name: "Пользователи", icon: "folder", go: "users" },
        { name: "Program Files", icon: "folder", go: "pf" },
        { name: "Windows", icon: "folder", go: "win" },
        { name: "SoundTwsWin", icon: "folder", go: "c/soundtws" },
        { name: "readme.txt", icon: "file", open: "notepad", arg: { text: "Добро пожаловать в симулятор Windows 7.\n\nЭтот файл можно править в Блокноте." } }
      ]
    },
    d: {
      title: "DATA (D:)",
      items: [
        { name: "Музыка", icon: "folder", go: "music" },
        { name: "Фото", icon: "folder", go: "photos" },
        { name: "Проекты", icon: "folder", go: "projects" }
      ]
    },
    users: { title: "Пользователи", items: [{ name: "Murzila", icon: "folder", go: "home" }] },
    home: {
      title: "Murzila",
      items: [
        { name: "Рабочий стол", icon: "folder", go: "desktop-folder" },
        { name: "Документы", icon: "folder", go: "docs" },
        { name: "Загрузки", icon: "folder", go: "downloads" }
      ]
    },
    "desktop-folder": {
      title: "Рабочий стол",
      items: [
        { name: "заметка.txt", icon: "file", open: "notepad", arg: { text: "Список дел:\n1. Проверить SoundTwsWin\n2. Настроить задержку Bluetooth\n3. Послушать музыку" } }
      ]
    },
    downloads: {
      title: "Загрузки",
      items: [
        { name: "SoundTwsWin.exe", icon: "exe", download: true },
        { name: "README.txt", icon: "file", open: "notepad", arg: { text: README } }
      ]
    },
    docs: {
      title: "Документы",
      items: [
        { name: "README.txt", icon: "file", open: "notepad", arg: { text: README } },
        { name: "заметка.txt", icon: "file", open: "notepad", arg: { text: "Симулятор Windows 7\n\nСделано для tprimeluc.github.io.\nИнтерфейс: Aero, Frutiger Aero." } }
      ]
    },
    pf: { title: "Program Files", items: [{ name: "SoundTwsWin", icon: "folder", go: "c/soundtws" }] },
    win: { title: "Windows", items: [{ name: "System32", icon: "folder", go: "sys32" }] },
    sys32: { title: "System32", items: [{ name: "cmd.exe", icon: "cmd", open: "cmd" }] },
    music: {
      title: "Музыка",
      items: [{ name: "Murzila Music", icon: "music", href: "https://tprimeluc.github.io/murzila-site/player/" }]
    },
    projects: {
      title: "Проекты",
      items: [
        { name: "SoundTwsWin", icon: "folder", go: "c/soundtws" },
        { name: "Сайт SoundTwsWin", icon: "globe", href: "https://tprimeluc.github.io/SoundTwsWin/download/" }
      ]
    },
    "c/soundtws": {
      title: "SoundTwsWin",
      items: [
        { name: "SoundTwsWin.exe", icon: "exe", download: true },
        { name: "README.txt", icon: "file", open: "notepad", arg: { text: README } },
        { name: "Сайт программы", icon: "globe", href: "https://tprimeluc.github.io/SoundTwsWin/download/" }
      ]
    },
    net: {
      title: "Сеть",
      items: [{ name: "murzila-pc", icon: "computer", go: "computer" }]
    }
  };

  function buildExplorer(body, win, arg) {
    var path = arg.path || "computer";
    var history = [];
    var fwd = [];

    body.innerHTML =
      '<div class="ex-toolbar">' +
        '<button class="exb" data-nav="back" title="Назад">' + svg24("arrow-l") + "</button>" +
        '<button class="exb" data-nav="fwd" title="Вперёд">' + svg24("arrow-r") + "</button>" +
        '<button class="exb" data-nav="up" title="Вверх">' + svg24("arrow-up") + "</button>" +
        "<span style=\"flex:1\"></span>" +
        '<button class="exb" data-act="props">' + svg24("info") + "Свойства</button>" +
      "</div>" +
      '<div class="ex-addr">' +
        '<div class="crumb" id="exCrumb"></div>' +
        '<label class="exsearch">' + svg24("search") + '<input type="search" placeholder="Поиск"></label>' +
      "</div>" +
      '<div class="ex-main">' +
        '<aside class="ex-side">' +
          "<h4>Избранное</h4>" +
          '<button data-go="desktop-folder">' + icon("folder") + "Рабочий стол</button>" +
          '<button data-go="downloads">' + icon("download") + "Загрузки</button>" +
          '<button data-go="docs">' + icon("file") + "Документы</button>" +
          "<h4>Компьютер</h4>" +
          '<button data-go="computer">' + icon("computer") + "Компьютер</button>" +
          '<button data-go="c">' + icon("drive") + "Локальный диск (C:)</button>" +
          '<button data-go="d">' + icon("drive") + "DATA (D:)</button>" +
          "<h4>Сеть</h4>" +
          '<button data-go="net">' + icon("net") + "Сеть</button>" +
        "</aside>" +
        '<div class="ex-list" id="exList"></div>' +
      "</div>" +
      '<div class="ex-status"><span id="exCount">0 объектов</span><span>Симулятор Windows 7</span></div>';

    var list = $("#exList", body);
    var crumb = $("#exCrumb", body);

    function nav(p, addHistory) {
      if (!FS[p]) return;
      if (addHistory !== false && p !== path) { history.push(path); fwd.length = 0; }
      path = p;
      render();
    }

    function render() {
      var node = FS[path];
      list.innerHTML = "";
      var parts = [];
      if (path === "computer") parts.push({ label: "Компьютер", p: "computer" });
      else {
        parts.push({ label: "Компьютер", p: "computer" });
        if (path === "c" || path === "d" || path === "net") parts.push({ label: node.title, p: path });
        else if (path.indexOf("c/") === 0) {
          parts.push({ label: "Локальный диск (C:)", p: "c" });
          parts.push({ label: node.title, p: path });
        } else {
          parts.push({ label: node.title, p: path });
        }
      }
      crumb.innerHTML = parts.map(function (x, i) {
        return '<button data-crumb="' + x.p + '">' + esc(x.label) + "</button>" + (i < parts.length - 1 ? '<span class="sep">›</span>' : "");
      }).join("");
      $$("[data-crumb]", crumb).forEach(function (b) {
        b.addEventListener("click", function () { nav(b.getAttribute("data-crumb")); });
      });

      node.items.forEach(function (it) {
        var b = document.createElement("button");
        b.className = "ex-item";
        b.innerHTML = icon(it.icon || "file") + "<span>" + esc(it.name) + "</span>";
        b.addEventListener("dblclick", function () {
          if (it.go) nav(it.go);
          else if (it.open) openApp(it.open, it.arg);
          else if (it.download) downloadFile();
          else if (it.href) window.open(it.href, "_blank", "noopener");
        });
        b.addEventListener("click", function () {});
        list.appendChild(b);
      });
      $("#exCount", body).textContent = node.items.length + " объектов";
      $$("[data-go]", body).forEach(function (b) {
        b.classList.toggle("on", b.getAttribute("data-go") === path);
      });
      var back = $('[data-nav="back"]', body);
      var forward = $('[data-nav="fwd"]', body);
      if (back) back.classList.toggle("dim", history.length === 0);
      if (forward) forward.classList.toggle("dim", fwd.length === 0);
      win.el.querySelector(".tb-title").textContent = node.title + " — Проводник";
    }

    $$("[data-nav]", body).forEach(function (b) {
      b.addEventListener("click", function () {
        var a = b.getAttribute("data-nav");
        if (a === "back" && history.length) { fwd.push(path); path = history.pop(); render(); }
        else if (a === "fwd" && fwd.length) { history.push(path); path = fwd.pop(); render(); }
        else if (a === "up") {
          var up = path === "computer" ? "computer" : path.indexOf("c/") === 0 ? "c" : "computer";
          nav(up);
        }
      });
    });
    $$("[data-go]", body).forEach(function (b) {
      b.addEventListener("click", function () { nav(b.getAttribute("data-go")); });
    });
    $('[data-act="props"]', body).addEventListener("click", function () { openApp("props"); });

    render();
  }

  function downloadFile() {
    var a = document.createElement("a");
    a.href = "https://tprimeluc.github.io/SoundTwsWin/download/SoundTwsWin.exe";
    a.download = "SoundTwsWin.exe";
    a.target = "_blank";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    dialog({
      title: "Загрузка",
      icon: "download",
      text: "Начинается загрузка SoundTwsWin.exe (770 КБ). Проверьте папку «Загрузки».",
      buttons: [{ label: "ОК", primary: true }]
    });
  }

  /* =======================================================================
     app: notepad
     ======================================================================= */
  function buildNotepad(body, win, arg) {
    body.innerHTML =
      '<div class="menubar" id="npMenu">' +
        '<button class="mbtn" data-m="file">Файл</button>' +
        '<button class="mbtn" data-m="edit">Правка</button>' +
        '<button class="mbtn" data-m="format">Формат</button>' +
        '<button class="mbtn" data-m="help">Справка</button>' +
      "</div>" +
      '<div class="np-wrap"><textarea class="np-ta" spellcheck="false"></textarea></div>' +
      '<div class="np-status"><span id="npPos">Стр 1, Стлб 1</span><span>Windows (CRLF)</span><span>UTF-8</span></div>';

    var ta = $(".np-ta", body);
    var pos = $("#npPos", body);
    ta.value = arg && arg.text ? arg.text :
      "Добро пожаловать в Блокнот Windows 7.\n\n" +
      "Этот симулятор работает прямо в браузере: окна можно перетаскивать,\n" +
      "разворачивать и прикреплять к краям экрана.\n\n" +
      "Что попробовать:\n" +
      "  · Пуск → Все программы\n" +
      "  · Правый клик по рабочему столу → Персонализация\n" +
      "  · Калькулятор, Paint и командная строка\n" +
      "  · Перетащите окно к верхнему краю — оно развернётся\n\n" +
      "Файл → Сохранить выгрузит этот текст как .txt.";

    function updatePos() {
      var upto = ta.value.slice(0, ta.selectionStart);
      var lines = upto.split("\n");
      pos.textContent = "Стр " + lines.length + ", Стлб " + (lines[lines.length - 1].length + 1);
    }
    ta.addEventListener("input", updatePos);
    ta.addEventListener("keyup", updatePos);
    ta.addEventListener("click", updatePos);

    function save() {
      var blob = new Blob([ta.value], { type: "text/plain;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "безымянный.txt";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    }

    var menus = {
      file: [
        { label: "Создать", action: function () { ta.value = ""; updatePos(); } },
        { label: "Сохранить…", action: save },
        { sep: true },
        { label: "Выход", action: function () { closeWin(win); } }
      ],
      edit: [
        { label: "Выделить всё", action: function () { ta.focus(); ta.select(); } },
        { label: "Время и дата", action: function () {
          var d = new Date();
          ta.setRangeText(d.toLocaleString("ru-RU"), ta.selectionStart, ta.selectionEnd, "end");
          updatePos(); ta.focus();
        } }
      ],
      format: [
        { label: "Перенос по словам", action: function () { ta.classList.toggle("wrap"); } }
      ],
      help: [
        { label: "О программе", action: function () {
          dialog({ title: "О программе «Блокнот»", icon: "notepad", text: "Блокнот — симулятор Windows 7.\nВерсия 6.1 (сборка 7601)" });
        } }
      ]
    };

    $$("[data-m]", body).forEach(function (b) {
      b.addEventListener("click", function () {
        var r = b.getBoundingClientRect();
        menuAt(r.left, r.bottom + 2, menus[b.getAttribute("data-m")]);
      });
    });

    setTimeout(function () { ta.focus(); }, 60);
  }

  /* =======================================================================
     app: calculator
     ======================================================================= */
  function buildCalc(body, win) {
    body.innerHTML =
      '<div class="calc">' +
        '<div class="calc-menu"><button>Вид</button><button>Правка</button><button>Справка</button></div>' +
        '<div class="calc-disp"><div class="expr" id="cExpr"></div><div class="val" id="cVal">0</div></div>' +
        '<div class="calc-grid" id="cGrid"></div>' +
      "</div>";

    var keys = [
      ["MC", "mem", 1, 1], ["MR", "mem", 1, 2], ["MS", "mem", 1, 3], ["M+", "mem", 1, 4], ["M-", "mem", 1, 5],
      ["←", "op", 2, 1], ["CE", "op", 2, 2], ["C", "op", 2, 3], ["±", "op", 2, 4], ["√", "op", 2, 5],
      ["7", "", 3, 1], ["8", "", 3, 2], ["9", "", 3, 3], ["/", "op", 3, 4], ["%", "op", 3, 5],
      ["4", "", 4, 1], ["5", "", 4, 2], ["6", "", 4, 3], ["*", "op", 4, 4], ["1/x", "op", 4, 5],
      ["1", "", 5, 1], ["2", "", 5, 2], ["3", "", 5, 3], ["-", "op", 5, 4], ["=", "eq eqrows", 5, 5],
      ["0", "zero", 6, 1], [".", "", 6, 3], ["+", "op", 6, 4]
    ];

    var grid = $("#cGrid", body);
    keys.forEach(function (k) {
      var b = document.createElement("button");
      b.className = "cbtn" + (k[1] ? " " + k[1] : "");
      b.textContent = k[0];
      b.style.gridRow = k[2];
      b.style.gridColumn = k[3];
      b.addEventListener("click", function () { press(k[0]); });
      grid.appendChild(b);
    });

    var valEl = $("#cVal", body);
    var exprEl = $("#cExpr", body);
    var cur = "0", acc = null, op = null, fresh = true, mem = 0;

    function fmt(n) {
      if (!isFinite(n)) return "Ошибка";
      var s = String(Math.round(n * 1e12) / 1e12);
      if (s.length > 15) s = Number(n).toPrecision(12).replace(/0+$/, "").replace(/\.$/, "");
      return s;
    }
    function show() {
      valEl.textContent = cur;
      exprEl.textContent = (acc !== null ? fmt(acc) + " " + sym(op) + " " : "") + (mem ? "M" : "");
    }
    function sym(o) { return { "*": "×", "/": "÷", "-": "−" }[o] || o || ""; }

    function apply(a, b, o) {
      if (o === "+") return a + b;
      if (o === "-") return a - b;
      if (o === "*") return a * b;
      if (o === "/") return b === 0 ? NaN : a / b;
      return b;
    }

    function press(k) {
      if (/^[0-9]$/.test(k)) {
        if (fresh) { cur = k; fresh = false; }
        else cur = cur === "0" ? k : (cur.length < 16 ? cur + k : cur);
      } else if (k === ".") {
        if (fresh) { cur = "0."; fresh = false; }
        else if (cur.indexOf(".") < 0) cur += ".";
      } else if (k === "C") { cur = "0"; acc = null; op = null; fresh = true; }
      else if (k === "CE") { cur = "0"; fresh = true; }
      else if (k === "←") { cur = cur.length > 1 ? cur.slice(0, -1) : "0"; }
      else if (k === "±") { cur = cur.charAt(0) === "-" ? cur.slice(1) : "-" + cur; }
      else if (k === "√") { cur = fmt(Math.sqrt(parseFloat(cur))); fresh = true; }
      else if (k === "1/x") { cur = fmt(1 / parseFloat(cur)); fresh = true; }
      else if (k === "%") {
        cur = acc !== null ? fmt(acc * parseFloat(cur) / 100) : fmt(parseFloat(cur) / 100);
        fresh = true;
      }
      else if (k === "MC") { mem = 0; }
      else if (k === "MR") { cur = fmt(mem); fresh = true; }
      else if (k === "MS") { mem = parseFloat(cur); }
      else if (k === "M+") { mem += parseFloat(cur); }
      else if (k === "M-") { mem -= parseFloat(cur); }
      else if (k === "=") {
        if (op !== null && acc !== null) {
          var r = apply(acc, parseFloat(cur), op);
          exprEl.textContent = fmt(acc) + " " + sym(op) + " " + fmt(parseFloat(cur)) + " =";
          cur = fmt(r); acc = null; op = null; fresh = true;
          valEl.textContent = cur;
          return;
        }
      } else {
        if (op !== null && acc !== null && !fresh) {
          acc = apply(acc, parseFloat(cur), op);
        } else {
          acc = parseFloat(cur);
        }
        op = k; fresh = true;
      }
      show();
    }

    function onKey(e) {
      if (state.active !== win) return;
      var k = e.key;
      if (/^[0-9]$/.test(k)) { press(k); }
      else if (k === "." || k === ",") { press("."); }
      else if (k === "+" || k === "-" || k === "*" || k === "/") { press(k); }
      else if (k === "Enter" || k === "=") { press("="); }
      else if (k === "Escape") { press("C"); }
      else if (k === "Backspace") { press("←"); }
      else return;
      e.preventDefault();
    }
    document.addEventListener("keydown", onKey);
    win.onClose = function () { document.removeEventListener("keydown", onKey); };
    show();
  }

  /* =======================================================================
     app: paint
     ======================================================================= */
  function buildPaint(body, win) {
    body.innerHTML =
      '<div class="paint">' +
        '<div class="paint-tools">' +
          '<button class="ptool on" data-tool="brush">' + svg24("paint") + "Кисть</button>" +
          '<button class="ptool" data-tool="eraser">' + svg24("close") + "Ластик</button>" +
          '<span class="paint-size">Толщина <input type="range" min="1" max="24" value="4" id="pSize"></span>' +
          '<div class="palette" id="pPal"></div>' +
          '<span style="flex:1"></span>' +
          '<button class="ptool" id="pClear">' + svg24("restart") + "Очистить</button>" +
          '<button class="ptool" id="pSave">' + svg24("download") + "Сохранить</button>" +
        "</div>" +
        '<div class="paint-canvas-wrap"><canvas width="760" height="430" id="pCanvas"></canvas></div>' +
      "</div>";

    var colors = ["#000000", "#5c7284", "#ffffff", "#c0392b", "#e67e22", "#f1c40f", "#3c9426", "#16a085", "#2f7fd1", "#8e44ad",
      "#7f8c8d", "#95a5a6", "#e8eef4", "#922b21", "#a04000", "#7d6608", "#1e6b12", "#0e6655", "#154360", "#4a235a"];
    var pal = $("#pPal", body);
    var color = "#10283d";
    colors.forEach(function (c) {
      var b = document.createElement("button");
      b.className = "sw" + (c === color ? " on" : "");
      b.style.background = c;
      b.title = c;
      b.addEventListener("click", function () {
        color = c;
        $$(".sw", pal).forEach(function (x) { x.classList.toggle("on", x === b); });
      });
      pal.appendChild(b);
    });

    var canvas = $("#pCanvas", body);
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    var tool = "brush", size = 4, drawing = false;

    $$("[data-tool]", body).forEach(function (b) {
      b.addEventListener("click", function () {
        tool = b.getAttribute("data-tool");
        $$("[data-tool]", body).forEach(function (x) { x.classList.toggle("on", x === b); });
      });
    });
    $("#pSize", body).addEventListener("input", function () { size = +this.value; });

    function pos(e) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height)
      };
    }
    canvas.addEventListener("pointerdown", function (e) {
      drawing = true;
      var p = pos(e);
      ctx.strokeStyle = tool === "eraser" ? "#ffffff" : color;
      ctx.lineWidth = tool === "eraser" ? size * 2.4 : size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = pos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    canvas.addEventListener("pointerup", function () { drawing = false; });
    canvas.addEventListener("pointercancel", function () { drawing = false; });

    $("#pClear", body).addEventListener("click", function () {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    });
    $("#pSave", body).addEventListener("click", function () {
      var a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = "рисунок.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }

  /* =======================================================================
     app: command prompt
     ======================================================================= */
  function buildCmd(body, win) {
    body.innerHTML =
      '<div class="cmd">' +
        '<div class="cmd-out" id="cOut"></div>' +
        '<div class="cmd-line"><span class="prompt" id="cPrompt">C:\\Users\\Murzila&gt;</span><input id="cIn" autocomplete="off" spellcheck="false" aria-label="Командная строка"></div>' +
      "</div>";

    var out = $("#cOut", body);
    var inp = $("#cIn", body);
    var prompt = $("#cPrompt", body);
    var cwd = "C:\\Users\\Murzila";
    var hist = [], hi = -1;

    function line(text, cls) {
      var d = document.createElement("div");
      if (cls) d.className = cls;
      d.textContent = text;
      out.appendChild(d);
      out.scrollTop = out.scrollHeight;
    }
    function promptText() { return cwd + ">"; }
    function updatePrompt() { prompt.textContent = promptText(); }
    updatePrompt();

    line("Microsoft Windows [Version 6.1.7601]");
    line("(c) Корпорация Майкрософт, 2009. Все права защищены.");
    line("Симулятор: введите help для списка команд.");
    line("");

    var commands = {
      help: function () {
        ["Доступные команды:", "  help            список команд", "  ver             версия Windows",
          "  date, time      дата и время", "  dir             содержимое папки", "  cd <папка>      переход",
          "  cls             очистка экрана", "  echo <текст>    вывод текста", "  whoami          текущий пользователь",
          "  ipconfig        сеть", "  start <app>     запуск приложения", "  exit            закрыть окно"].forEach(function (l) { line(l); });
      },
      ver: function () { line("Microsoft Windows [Version 6.1.7601] (симулятор)"); },
      date: function () { line("Текущая дата: " + new Date().toLocaleDateString("ru-RU")); },
      time: function () { line("Текущее время: " + new Date().toLocaleTimeString("ru-RU")); },
      whoami: function () { line("murzila-pc\\murzila"); },
      dir: function () {
        line(" Содержимое папки " + cwd);
        line("");
        line("14.12.2026  17:20    <DIR>          Документы");
        line("14.12.2026  17:20    <DIR>          Загрузки");
        line("14.12.2026  17:20    <DIR>          Рабочий стол");
        line("14.12.2026  17:21             2 048 заметка.txt");
        line("               1 файл(ов)          2 048 байт");
      },
      ipconfig: function () {
        line("");
        line("Настройка протокола IP для Windows");
        line("");
        line("Адаптер Ethernet:");
        line("   IPv4-адрес . . . . . . . . . : 192.168.1.58");
        line("   Маска подсети  . . . . . . . : 255.255.255.0");
        line("   Основной шлюз  . . . . . . . : 192.168.1.1");
        line("");
      }
    };

    function run(raw) {
      var text = raw.trim();
      line(promptText() + " " + text);
      if (!text) return;
      hist.push(text); hi = hist.length;
      var parts = text.split(/\s+/);
      var cmd = parts[0].toLowerCase();
      var rest = text.slice(parts[0].length).trim();

      if (cmd === "cls") { out.innerHTML = ""; return; }
      if (cmd === "echo") { line(rest); return; }
      if (cmd === "cd") {
        if (!rest || rest === "..") { cwd = "C:\\Users\\Murzila"; }
        else if (rest === "C:" || rest === "c:") { cwd = "C:\\"; }
        else { cwd = rest.replace(/\/$/, ""); }
        updatePrompt();
        return;
      }
      if (cmd === "exit") { closeWin(win); return; }
      if (cmd === "start") {
        var name = rest.toLowerCase();
        var map = { notepad: "notepad", calc: "calc", paint: "paint", cmd: "cmd", control: "control", explorer: "computer" };
        if (map[name]) { openApp(map[name]); line("Запуск: " + rest); }
        else line("Не удалось найти программу: " + rest, "err");
        return;
      }
      if (commands[cmd]) { commands[cmd](); return; }
      line("'" + parts[0] + "' не является внутренней или внешней командой.", "err");
      line("Введите help для списка команд.", "err");
    }

    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        var v = inp.value;
        inp.value = "";
        run(v);
      } else if (e.key === "ArrowUp") {
        if (hist.length) { hi = Math.max(0, hi - 1); inp.value = hist[hi] || ""; }
        e.preventDefault();
      } else if (e.key === "ArrowDown") {
        if (hist.length) { hi = Math.min(hist.length, hi + 1); inp.value = hist[hi] || ""; }
        e.preventDefault();
      }
    });
    body.addEventListener("click", function (e) {
      if (!e.target.closest("input")) inp.focus();
    });
    setTimeout(function () { inp.focus(); }, 80);
  }

  /* =======================================================================
     app: control panel
     ======================================================================= */
  function buildControl(body) {
    body.innerHTML =
      '<div class="cp"><div class="cp-body">' +
        "<h3>Персонализация</h3>" +
        '<div class="hint">Выберите фон рабочего стола. Оформление сохранится в браузере.</div>' +
        '<div class="walls" id="cpWalls"></div>' +
        '<div class="cp-sep"></div>' +
        "<h3>Экран</h3>" +
        '<div class="cp-row"><span>Разрешение:</span><b id="cpRes">—</b></div>' +
        '<div class="cp-row"><span>Ориентация:</span> Альбомная</div>' +
        '<div class="cp-row"><span>Прозрачность Aero:</span><input type="range" min="0" max="100" value="72" id="cpAero"></div>' +
        '<div class="cp-sep"></div>' +
        "<h3>Гаджеты</h3>" +
        '<div class="cp-row"><label><input type="checkbox" id="cpGadgets" checked> Показывать часы и погоду на рабочем столе</label></div>' +
        '<div class="cp-sep"></div>' +
        '<div class="cp-row"><button class="btn" id="cpSys">Сведения о системе</button><button class="btn" id="cpSound">Звук</button></div>' +
      "</div></div>";

    var host = $("#cpWalls", body);
    WALLS.forEach(function (w) {
      var b = document.createElement("button");
      b.className = "wall" + (state.wall === w.id ? " on" : "");
      b.innerHTML = '<div class="prev" style="background-image:url(\'' + w.url + '\')"></div><span>' + esc(w.name) + "</span>";
      b.addEventListener("click", function () {
        setWall(w.id, true);
        $$(".wall", host).forEach(function (x) { x.classList.toggle("on", x === b); });
      });
      host.appendChild(b);
    });

    $("#cpRes", body).textContent = window.innerWidth + " × " + window.innerHeight;
    $("#cpAero", body).addEventListener("input", function () {
      document.documentElement.style.setProperty("--glass-line", "rgba(255,255,255," + (this.value / 100 * 0.8 + 0.1).toFixed(2) + ")");
    });
    $("#cpGadgets", body).addEventListener("change", function () {
      $("#gadgets").style.display = this.checked ? "" : "none";
    });
    $("#cpSys", body).addEventListener("click", function () { openApp("props"); });
    $("#cpSound", body).addEventListener("click", function () { $("#trayVol").click(); });
  }

  /* =======================================================================
     app: system properties
     ======================================================================= */
  function buildProps(body) {
    body.innerHTML =
      '<div class="cp"><div class="cp-body">' +
        '<div class="sys">' +
          '<div class="logo">' + icon("computer") + "<div>Windows 7<strong style=\"display:block;font-size:12px;font-weight:400;color:#6d8091\">Ultimate · симулятор</strong></div></div>" +
          "<b>Murzila-PC</b><br>" +
          "Процессор: Murzila Core i7-9700 · 3.00 ГГц<br>" +
          "Установленная память (ОЗУ): 8,00 ГБ<br>" +
          "Тип системы: 64-разрядная операционная система<br>" +
          "Перо и сенсорный ввод: доступно<br>" +
          "<br>" +
          "Активация Windows: <span style=\"color:#2f8a3c\">активна</span><br>" +
          "Код продукта: 00426-OEM-8992662-00006<br>" +
          "<br>" +
          "Сборка: 7601 · Service Pack 1<br>" +
          "Браузер: " + esc(navigator.userAgent.split(") ")[0].slice(0, 80)) + ")" +
        "</div>" +
      "</div></div>";
  }

  /* =======================================================================
     app: recycle
     ======================================================================= */
  function buildRecycle(body) {
    body.innerHTML =
      '<div class="empty">' + icon("recycle") +
      "<div>Эта папка пуста.</div>" +
      '<div style="font-size:11.5px;color:#8798a6">Удалённые файлы появятся здесь.</div>' +
      "</div>";
  }

  /* =======================================================================
     app: SoundTwsWin setup
     ======================================================================= */
  function buildSetup(body, win) {
    var step = 0;
    var pct = 0;
    var timer = null;

    body.innerHTML =
      '<div class="setup">' +
        '<div class="setup-head">' + icon("exe") +
          '<div><b>Установка SoundTwsWin</b><span>Один источник звука на 2–6 устройств</span></div>' +
        "</div>" +
        '<div class="setup-body" id="suBody"></div>' +
        '<div class="setup-foot"><span class="sp"></span><button class="btn primary" id="suNext">Далее</button><button class="btn" id="suCancel">Отмена</button></div>' +
      "</div>";

    var bodyEl = $("#suBody", body);
    var next = $("#suNext", body);

    function render() {
      if (step === 0) {
        bodyEl.innerHTML =
          "<b>Мастер установки SoundTwsWin 1.1.0</b>" +
          "<p>Программа копирует живой звук с одного источника на 2–6 выходов одновременно.</p>" +
          "<ul><li>Захват системного звука или микрофона</li><li>Своя громкость и задержка на каждый выход</li>" +
          "<li>Ретро-интерфейс Windows 95/98</li><li>Размер: 770 КБ, установщик не требуется</li></ul>" +
          "<p style=\"color:#5c7284\">Для запуска нужен .NET 10 Desktop Runtime.</p>";
        next.textContent = "Установить";
        next.disabled = false;
      } else if (step === 1) {
        bodyEl.innerHTML =
          "<b>Установка…</b>" +
          "<div class=\"progress\"><i id=\"suBar\"></i></div>" +
          "<div class=\"progress-num\" id=\"suNum\">0%</div>" +
          "<p style=\"color:#5c7284\">Копирование файлов и создание ярлыков.</p>";
        next.disabled = true;
        pct = 0;
        timer = setInterval(function () {
          pct = Math.min(100, pct + Math.random() * 9 + 3);
          var bar = $("#suBar", body);
          var num = $("#suNum", body);
          if (!bar) { clearInterval(timer); return; }
          bar.style.width = pct + "%";
          num.textContent = Math.round(pct) + "%";
          if (pct >= 100) {
            clearInterval(timer);
            step = 2;
            render();
          }
        }, 180);
      } else {
        bodyEl.innerHTML =
          "<b>Установка завершена</b>" +
          "<p>SoundTwsWin установлен в папку <code>Program Files\\SoundTwsWin</code>.</p>" +
          "<p>Ярлыки созданы на рабочем столе и в меню «Пуск».</p>" +
          "<p style=\"color:#5c7284\">Откройте страницу загрузки, чтобы получить exe-файл для настоящего ПК.</p>";
        next.textContent = "Открыть страницу";
        next.disabled = false;
      }
    }

    next.addEventListener("click", function () {
      if (step === 0) { step = 1; render(); }
      else if (step === 2) { window.open("https://tprimeluc.github.io/SoundTwsWin/download/", "_blank", "noopener"); }
    });
    $("#suCancel", body).addEventListener("click", function () {
      if (timer) clearInterval(timer);
      closeWin(win);
    });
    win.onClose = function () { if (timer) clearInterval(timer); };
    render();
  }

  /* =======================================================================
     app registry
     ======================================================================= */
  APPS.computer = { title: "Компьютер", icon: "computer", w: 820, h: 540, build: buildExplorer, arg: { path: "computer" } };
  APPS.docs = { title: "Документы", icon: "folder", w: 760, h: 500, build: buildExplorer, arg: { path: "docs" } };
  APPS.notepad = { title: "Блокнот", icon: "notepad", w: 700, h: 500, build: buildNotepad };
  APPS.calc = { title: "Калькулятор", icon: "calc", w: 330, h: 460, build: buildCalc };
  APPS.paint = { title: "Paint", icon: "paint", w: 820, h: 590, build: buildPaint };
  APPS.cmd = { title: "Командная строка", icon: "cmd", w: 720, h: 440, build: buildCmd };
  APPS.control = { title: "Панель управления", icon: "control", w: 640, h: 560, build: buildControl };
  APPS.props = { title: "Сведения о системе", icon: "computer", w: 560, h: 430, build: buildProps };
  APPS.recycle = { title: "Корзина", icon: "recycle", w: 520, h: 360, build: buildRecycle };
  APPS.setup = { title: "Установка SoundTwsWin", icon: "exe", w: 560, h: 420, build: buildSetup };

  /* =======================================================================
     keyboard shortcuts
     ======================================================================= */
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeStart();
      hideCtx();
      $("#overlay").classList.remove("open");
      selectIcon(null);
    }
    if (e.ctrlKey && e.key === "Escape") {
      e.preventDefault();
      startOpen ? closeStart() : openStart();
    }
    if (e.altKey && e.key === "F4" && state.active) {
      e.preventDefault();
      closeWin(state.active);
    }
  });

  /* =======================================================================
     boot
     ======================================================================= */
  var skipBoot = false;
  try { skipBoot = sessionStorage.getItem("win7-booted") === "1"; } catch (e) {}
  if (/[?&]noboot/.test(location.search)) skipBoot = true;
  if (skipBoot) {
    $("#boot").style.display = "none";
    state.booted = true;
  } else {
    boot();
    try { sessionStorage.setItem("win7-booted", "1"); } catch (e) {}
  }

  /* deep link: /windows/?app=computer */
  window.__win7 = { openApp: openApp, openStart: openStart, closeStart: closeStart, setWall: setWall, state: state, dialog: dialog };
  (function deepLink() {
    var m = /[?&]app=([\w-]+)/.exec(location.search);
    var openMenu = /[?&]start=1/.test(location.search);
    var delay = skipBoot ? 150 : 2500;
    if (m && APPS[m[1]]) setTimeout(function () { openApp(m[1]); }, delay);
    if (openMenu) setTimeout(openStart, delay + 120);
  })();

  /* first-run hint */
  setTimeout(function () {
    if (!state.booted) return;
    if (/[?&]nohelp/.test(location.search)) return;
    try {
      if (localStorage.getItem("win7-hint") === "1") return;
      localStorage.setItem("win7-hint", "1");
    } catch (e) {}
    dialog({
      title: "Windows 7",
      icon: "info",
      html: "<b>Это симулятор, а не настоящая Windows.</b><br><br>" +
        "Окна можно перетаскивать, разворачивать двойным щелчком по заголовку и прикреплять к краям экрана.<br><br>" +
        "Начните с кнопки «Пуск» или двойного щелчка по значку на рабочем столе.",
      buttons: [{ label: "Начать", primary: true }]
    });
  }, 2900);
})();
