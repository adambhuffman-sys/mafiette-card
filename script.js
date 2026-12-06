(function () {
  var app = document.getElementById("app");
  var toastEl = document.getElementById("toast");
  var data = null;
  var state = {
    set: (function () {
      var s = document.documentElement.getAttribute("data-set");
      return s === "wide" || s === "tall" || s === "r2" ? s : "r2";
    })(),
    view: "gallery",
    id: null,
    mode: "trim",
    actual: false,
    cal: readCal(),
    group: "all",
    showDismissed: false,
    picks: { r2: [], wide: [], tall: [] },
    favOnly: false,
    evals: readEvals()
  };
  var inspectShell = "";
  var shown = "";
  var scrollKey = "";
  var scale = 1;
  var tx = 0;
  var ty = 0;
  var pointers = new Map();
  var pinch = null;
  var swipe = null;
  var toastTimer = 0;

  var MODE_HELP = {
    trim: "Cut size, with no bleed.",
    bleed: "Artwork plus 0.125 in bleed on every side.",
    guides: "Red box is the trim. Dashed gold box is the safe zone, 0.125 in inside the trim.",
    sheet: "27-up US Letter simulation: 9 cards × 3 stickers.",
    card: "Three copies of this sticker make one 2.36 × 3.35 in card."
  };

  function readCal() {
    try {
      var n = parseFloat(localStorage.getItem("mafiette-cal"));
      if (n >= 0.5 && n <= 2) return n;
    } catch (e) {}
    return 1;
  }

  function readEvals() {
    try {
      var raw = JSON.parse(localStorage.getItem("mafiette-evals") || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch (e) {
      return {};
    }
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2200);
  }

  function designs() {
    return data.sets[state.set].designs;
  }

  function passesGroup(d) {
    if (state.set !== "r2" || state.group === "all") return true;
    return d.group === state.group;
  }

  function isDismissed(id) {
    return !!ev(id).dismissed;
  }

  function galleryList() {
    return designs().filter(function (d) {
      if (!passesGroup(d)) return false;
      if (isDismissed(d.id) && !state.showDismissed) return false;
      return true;
    });
  }

  function navList() {
    return designs().filter(function (d) {
      if (!passesGroup(d)) return false;
      if (isDismissed(d.id) && !state.showDismissed && d.id !== state.id) return false;
      return true;
    });
  }

  function currentDesign() {
    var id = state.id;
    var list = designs();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function findDesign(id) {
    var keys = ["r2", "wide", "tall"];
    for (var k = 0; k < keys.length; k++) {
      var list = data.sets[keys[k]].designs;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return { set: keys[k], design: list[i] };
      }
    }
    return null;
  }

  function ev(id) {
    var e = state.evals[id];
    if (!e) return { rating: 0, favorite: false, notes: "", dismissed: false };
    return {
      rating: e.rating || 0,
      favorite: !!e.favorite,
      notes: e.notes || "",
      dismissed: !!e.dismissed
    };
  }

  function setEv(id, patch) {
    var cur = ev(id);
    if (patch.rating != null) cur.rating = patch.rating;
    if (patch.favorite != null) cur.favorite = patch.favorite;
    if (patch.notes != null) cur.notes = patch.notes;
    if (patch.dismissed != null) cur.dismissed = !!patch.dismissed;
    var notes = String(cur.notes || "").trim();
    if (!cur.rating && !cur.favorite && !notes && !cur.dismissed) delete state.evals[id];
    else {
      var saved = { rating: cur.rating, favorite: cur.favorite, notes: cur.notes || "" };
      if (cur.dismissed) saved.dismissed = true;
      state.evals[id] = saved;
    }
    try { localStorage.setItem("mafiette-evals", JSON.stringify(state.evals)); } catch (e) {}
    if (cur.dismissed) {
      var picks = state.picks[state.set];
      if (picks) {
        var at = picks.indexOf(id);
        if (at >= 0) picks.splice(at, 1);
      }
    }
  }

  function applySearch(search) {
    var p = new URLSearchParams(search);
    var set = p.get("set");
    if (set === "r2" || set === "wide" || set === "tall") state.set = set;
    var group = p.get("group");
    if (group === "bold" || group === "simple" || group === "all") state.group = group;
    var view = p.get("view");
    state.view = view === "inspect" || view === "rank" || view === "compare" ? view : "gallery";
    state.id = p.get("id");
    var mode = p.get("mode");
    state.mode = mode === "bleed" || mode === "guides" || mode === "sheet" || mode === "card" ? mode : "trim";
    state.actual = p.get("actual") === "1";
    if (state.view === "compare" && p.has("ids")) {
      var ids = p.get("ids").split(",").filter(Boolean).slice(0, 4);
      state.picks[state.set] = ids.filter(function (id) {
        return data.sets[state.set].designs.some(function (d) { return d.id === id; });
      });
    }
    if (state.view === "inspect") {
      var found = findDesign(state.id);
      if (!found) {
        state.view = "gallery";
        state.id = null;
      } else {
        state.set = found.set;
      }
    }
    document.documentElement.setAttribute("data-set", state.set);
    document.documentElement.style.setProperty("--cal", String(state.cal));
  }

  function writeUrl(push) {
    var p = new URLSearchParams();
    p.set("set", state.set);
    if (state.set === "r2" && state.group !== "all") p.set("group", state.group);
    if (state.view !== "gallery") p.set("view", state.view);
    if (state.view === "inspect" && state.id) {
      p.set("id", state.id);
      if (state.mode !== "trim") p.set("mode", state.mode);
      if (state.actual) p.set("actual", "1");
    }
    if (state.view === "compare" && state.picks[state.set].length) {
      p.set("ids", state.picks[state.set].join(","));
    }
    var url = location.pathname + "?" + p.toString();
    var hist = { view: state.view, id: state.id, set: state.set };
    if (push) history.pushState(hist, "", url);
    else history.replaceState(hist, "", url);
    try { localStorage.setItem("mafiette-set", state.set); } catch (e) {}
  }

  function maybeScroll() {
    var key = state.view + ":" + (state.view === "inspect" ? state.id : "");
    if (key !== scrollKey) {
      scrollKey = key;
      window.scrollTo(0, 0);
    }
  }

  function updateChrome() {
    document.querySelectorAll("[data-set-btn]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-set-btn") === state.set ? "true" : "false");
    });
    document.querySelectorAll("[data-view-btn]").forEach(function (b) {
      var on = b.getAttribute("data-view-btn") === state.view;
      if (on) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    var picks = state.picks[state.set] || [];
    document.getElementById("pick-count").textContent = picks.length ? "(" + picks.length + ")" : "";
    var set = data.sets[state.set];
    var prefix = state.set === "tall" ? "Round 1 · vertical thirds · " : state.set === "wide" ? "Round 1 · horizontal thirds · " : "Round 2 · horizontal thirds · ";
    document.getElementById("set-caption").textContent = prefix + set.trimIn[0] + " × " + set.trimIn[1] + " in";
    var gf = document.getElementById("group-filter");
    if (gf) gf.hidden = state.set !== "r2";
    document.querySelectorAll("[data-group]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-group") === state.group ? "true" : "false");
    });
  }

  function render() {
    updateChrome();
    if (state.view !== "inspect") {
      inspectShell = "";
      shown = "";
    }
    if (state.view === "gallery") renderGallery();
    else if (state.view === "rank") renderRank();
    else if (state.view === "compare") renderCompare();
    else renderInspect();
    maybeScroll();
  }

  function starButtons(id) {
    var rating = ev(id).rating;
    var html = '<div class="stars" role="radiogroup" aria-label="Rating">';
    for (var n = 1; n <= 5; n++) {
      var on = rating >= n;
      html += '<button type="button" role="radio" data-star="' + n + '" aria-checked="' + (on ? "true" : "false") + '" aria-label="' + n + " of 5" + (rating === n ? ", activate to clear" : "") + '">' + (on ? "★" : "☆") + "</button>";
    }
    return html + "</div>";
  }

  function evalMarkup(id) {
    var e = ev(id);
    return '<div class="eval-row" data-id="' + esc(id) + '">' +
      starButtons(id) +
      '<button type="button" class="heart-btn" data-heart="' + esc(id) + '" aria-pressed="' + (e.favorite ? "true" : "false") + '">' + (e.favorite ? "♥ Favorited" : "♡ Favorite") + "</button>" +
      "</div>" +
      '<button type="button" class="dismiss-wide" data-dismiss="' + esc(id) + '" aria-pressed="' + (e.dismissed ? "true" : "false") + '">' + (e.dismissed ? "Undo dismiss" : "✕ Dismiss") + "</button>" +
      '<label class="notes-label">Notes<textarea class="notes" data-notes="' + esc(id) + '" placeholder="Notes for this design">' + esc(e.notes) + "</textarea></label>";
  }

  function renderGallery() {
    var set = data.sets[state.set];
    var picks = state.picks[state.set] || [];
    var visible = galleryList();
    var dismissedCount = designs().filter(function (d) {
      return passesGroup(d) && isDismissed(d.id);
    }).length;
    var cards = visible.map(function (d) {
      var e = ev(d.id);
      var picked = picks.indexOf(d.id) !== -1;
      var eager = d.number <= "04";
      var tag = state.set === "r2" ? '<span class="tag">' + (d.group === "simple" ? "Simple" : "Bold") + "</span>" : "";
      var dismissBtn = e.dismissed
        ? '<button type="button" class="dismiss is-restore" data-dismiss="' + d.id + '" aria-pressed="true" aria-label="Restore ' + esc(d.number + " " + d.name) + '">Undo</button>'
        : '<button type="button" class="dismiss" data-dismiss="' + d.id + '" aria-pressed="false" aria-label="Dismiss ' + esc(d.number + " " + d.name) + '">✕</button>';
      return '<article class="tile' + (e.dismissed ? " is-dismissed" : "") + '">' +
        dismissBtn +
        '<button type="button" class="pick" data-pick="' + d.id + '" aria-pressed="' + (picked ? "true" : "false") + '" aria-label="' + (picked ? "Remove " : "Add ") + esc(d.number + " " + d.name) + (picked ? " from compare" : " to compare") + '">' + (picked ? "✓" : "+") + "</button>" +
        '<button type="button" class="open" data-open="' + d.id + '">' +
          '<span class="thumb"><img src="' + esc(d.trim) + '" alt="" width="' + set.trimPx[0] + '" height="' + set.trimPx[1] + '"' + (eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async"></span>' +
          '<span class="details"><span class="meta"><span class="num">' + esc(d.number) + "</span>" + tag +
            (e.favorite ? '<span class="heart" aria-hidden="true">♥</span>' : "") +
            (e.rating ? '<span class="mini-stars" aria-label="' + e.rating + ' of 5">' + "★".repeat(e.rating) + "☆".repeat(5 - e.rating) + "</span>" : "") +
          "</span>" +
          '<span class="name">' + esc(d.name) + "</span>" +
          '<span class="concept">' + esc(d.description) + "</span></span>" +
        "</button></article>";
    }).join("");
    var tools = "";
    if (dismissedCount) {
      tools = '<div class="gallery-tools"><button type="button" id="show-dismissed" aria-pressed="' + (state.showDismissed ? "true" : "false") + '">' +
        (state.showDismissed ? "Hide dismissed" : "Show dismissed (" + dismissedCount + ")") + "</button></div>";
    }
    var empty = "";
    if (!cards) {
      empty = '<p class="empty">' + (dismissedCount && !state.showDismissed ? "Everything in this view is dismissed." : "No designs in this filter.") + "</p>";
    }
    var bar = '<div class="compare-bar"' + (picks.length ? "" : " hidden") + ">" +
      "<p>" + (picks.length < 2 ? "Select 2 to 4 designs to compare." : picks.length + " selected. Same scale in compare.") + "</p>" +
      '<button type="button" data-go-compare' + (picks.length < 2 ? " disabled" : "") + ">Compare</button>" +
      '<button type="button" data-clear-picks>Clear</button></div>';
    app.innerHTML = tools + empty + '<div class="grid">' + cards + "</div>" + bar;
  }

  function renderRank() {
    var list = designs().slice().sort(function (a, b) {
      var ea = ev(a.id);
      var eb = ev(b.id);
      if (eb.rating !== ea.rating) return eb.rating - ea.rating;
      var fa = ea.favorite ? 1 : 0;
      var fb = eb.favorite ? 1 : 0;
      if (fb !== fa) return fb - fa;
      return a.number < b.number ? -1 : a.number > b.number ? 1 : 0;
    }).filter(function (d) {
      if (!passesGroup(d) || isDismissed(d.id)) return false;
      return !state.favOnly || ev(d.id).favorite;
    });
    var rows = list.map(function (d) {
      return '<article class="rank-row" data-id="' + d.id + '">' +
        '<button type="button" class="open-link" data-open="' + d.id + '"><img src="' + esc(d.trim) + '" alt=""></button>' +
        "<div><h3><button type=\"button\" class=\"open-link\" data-open=\"" + d.id + "\">" + esc(d.number + " " + d.name) + "</button></h3>" +
        "<p class=\"concept\">" + esc(d.description) + "</p>" +
        evalMarkup(d.id) + "</div></article>";
    }).join("");
    if (!rows) rows = '<p class="empty">' + (state.favOnly ? "No favorites in this view." : "Nothing to rank in this view.") + "</p>";
    app.innerHTML = '<section class="rank"><div class="rank-tools"><h2>Favorites / Rankings</h2>' +
      '<button type="button" id="fav-only" aria-pressed="' + (state.favOnly ? "true" : "false") + '">' + (state.favOnly ? "Showing favorites" : "Favorites only") + "</button></div>" +
      '<p class="caption">Sorted by rating, highest first. Dismissed designs are left out. Export copies every set.</p>' +
      '<div class="rank-list">' + rows + "</div></section>";
  }

  function renderCompare() {
    var ids = state.picks[state.set];
    var set = data.sets[state.set];
    if (ids.length < 2) {
      app.innerHTML = '<section class="empty"><h2>Compare</h2><p>Pick 2 to 4 designs from the gallery. They line up at the same scale.</p><button type="button" data-view-jump="gallery">Back to gallery</button></section>';
      return;
    }
    var figures = ids.map(function (id) {
      var d = null;
      for (var i = 0; i < set.designs.length; i++) if (set.designs[i].id === id) d = set.designs[i];
      if (!d) return "";
      var e = ev(d.id);
      return "<figure><button type=\"button\" class=\"open\" data-open=\"" + d.id + "\"><img src=\"" + esc(d.trim) + "\" alt=\"" + esc(d.number + " " + d.name) + "\"></button><figcaption><strong>" + esc(d.number + " " + d.name) + "</strong><br>" + (e.rating ? e.rating + "/5" : "Unrated") + (e.favorite ? " · ♥" : "") + "</figcaption></figure>";
    }).join("");
    app.innerHTML = '<section class="compare"><h2>Compare <span>same scale · ' + esc(set.label) + "</span></h2><div class=\"compare-row\">" + figures + "</div></section>";
  }

  function guideBoxes(set) {
    var b = set.bleedIn;
    var bw = set.bleedCanvasIn[0];
    var bh = set.bleedCanvasIn[1];
    function box(inset) {
      var left = inset / bw * 100;
      var top = inset / bh * 100;
      var width = (bw - inset * 2) / bw * 100;
      var height = (bh - inset * 2) / bh * 100;
      return "left:" + left.toFixed(4) + "%;top:" + top.toFixed(4) + "%;width:" + width.toFixed(4) + "%;height:" + height.toFixed(4) + "%";
    }
    return { trim: box(b), safe: box(b * 2) };
  }

  function artSpec(d, set) {
    var alt = esc(d.number + " " + d.name);
    if (state.mode === "card") {
      var cls = state.set === "tall" ? "tall" : "wide";
      var imgs = [0, 1, 2].map(function () {
        return '<img src="' + esc(d.trim) + '" alt="" draggable="false">';
      }).join("");
      return {
        key: "card:" + d.id,
        wIn: 2.36,
        hIn: 3.35,
        px: [2.36, 3.35],
        html: '<div class="card-stack ' + cls + '" role="img" aria-label="' + alt + ', three copies as one card">' + imgs + "</div>"
      };
    }
    if (state.mode === "sheet") {
      return {
        key: "sheet:" + d.id,
        wIn: 8.5,
        hIn: 11,
        px: set.sheetPx,
        html: '<img class="art" src="' + esc(d.sheet) + '" alt="' + alt + ', 27-up sheet" draggable="false">'
      };
    }
    if (state.mode === "trim") {
      return {
        key: "trim:" + d.id,
        wIn: set.trimIn[0],
        hIn: set.trimIn[1],
        px: set.trimPx,
        html: '<img class="art" src="' + esc(d.trim) + '" alt="' + alt + ', trim size" draggable="false">'
      };
    }
    var guides = "";
    if (state.mode === "guides") {
      var g = guideBoxes(set);
      guides = '<div class="guide trim" data-guide="trim" style="' + g.trim + '"></div>' +
        '<div class="guide safe" data-guide="safe" style="' + g.safe + '"></div>';
    }
    return {
      key: state.mode + ":" + d.id,
      wIn: set.bleedCanvasIn[0],
      hIn: set.bleedCanvasIn[1],
      px: set.bleedPx,
      html: '<img class="art" src="' + esc(d.bleed) + '" alt="' + alt + ', with bleed" draggable="false">' + guides
    };
  }

  function layoutCanvas() {
    var canvas = document.getElementById("canvas");
    var vp = document.getElementById("viewport");
    var d = currentDesign();
    if (!canvas || !vp || !d) return;
    var spec = artSpec(d, data.sets[state.set]);
    var maxW = Math.max(40, vp.clientWidth - 8);
    var maxH = Math.max(40, vp.clientHeight - 8);
    var w;
    var h;
    if (state.actual) {
      w = spec.wIn * 96 * state.cal;
      h = spec.hIn * 96 * state.cal;
    } else {
      var aspect = spec.px[0] / spec.px[1];
      w = maxW;
      h = w / aspect;
      if (h > maxH) {
        h = maxH;
        w = h * aspect;
      }
    }
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
  }

  function minScale() {
    if (!state.actual) return 1;
    var vp = document.getElementById("viewport");
    var canvas = document.getElementById("canvas");
    if (!vp || !canvas) return 1;
    var w = canvas.offsetWidth;
    var h = canvas.offsetHeight;
    if (!w || !h) return 1;
    return Math.min(1, (vp.clientWidth - 12) / w, (vp.clientHeight - 12) / h);
  }

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function clampPan() {
    var vp = document.getElementById("viewport");
    var canvas = document.getElementById("canvas");
    if (!vp || !canvas) return;
    var vw = vp.clientWidth;
    var vh = vp.clientHeight;
    var w = canvas.offsetWidth * scale;
    var h = canvas.offsetHeight * scale;
    if (w <= vw) tx = (vw - w) / 2;
    else tx = Math.min(0, Math.max(vw - w, tx));
    if (h <= vh) ty = (vh - h) / 2;
    else ty = Math.min(0, Math.max(vh - h, ty));
  }

  function applyTransform() {
    var canvas = document.getElementById("canvas");
    if (!canvas) return;
    canvas.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ")";
    var btn = document.getElementById("reset-view");
    if (btn) btn.hidden = Math.abs(scale - 1) < 0.02;
  }

  function resetView() {
    scale = 1;
    layoutCanvas();
    var vp = document.getElementById("viewport");
    var canvas = document.getElementById("canvas");
    if (!vp || !canvas) return;
    var w = canvas.offsetWidth;
    var h = canvas.offsetHeight;
    tx = w <= vp.clientWidth ? (vp.clientWidth - w) / 2 : 0;
    ty = h <= vp.clientHeight ? (vp.clientHeight - h) / 2 : 0;
    applyTransform();
  }

  function zoomAt(clientX, clientY, next) {
    var vp = document.getElementById("viewport");
    if (!vp) return;
    var rect = vp.getBoundingClientRect();
    var x = clientX - rect.left;
    var y = clientY - rect.top;
    var prev = scale || 1;
    next = clamp(next, minScale(), 8);
    var cx = (x - tx) / prev;
    var cy = (y - ty) / prev;
    scale = next;
    tx = x - cx * scale;
    ty = y - cy * scale;
    clampPan();
    applyTransform();
  }

  function overflowed() {
    var vp = document.getElementById("viewport");
    var canvas = document.getElementById("canvas");
    if (!vp || !canvas) return false;
    return canvas.offsetWidth * scale > vp.clientWidth + 2 || canvas.offsetHeight * scale > vp.clientHeight + 2;
  }

  function bindViewer(vp) {
    pointers.clear();
    pinch = null;
    swipe = null;
    vp.addEventListener("pointerdown", function (e) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      try { vp.setPointerCapture(e.pointerId); } catch (err) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        swipe = { x: e.clientX, y: e.clientY, t: Date.now(), pan: false };
        pinch = null;
      } else if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        pinch = {
          dist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
          scale: scale
        };
        swipe = null;
      }
    });
    vp.addEventListener("pointermove", function (e) {
      if (!pointers.has(e.pointerId)) return;
      var prev = pointers.get(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2 && pinch) {
        var pts = Array.from(pointers.values());
        var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        var midX = (pts[0].x + pts[1].x) / 2;
        var midY = (pts[0].y + pts[1].y) / 2;
        zoomAt(midX, midY, pinch.scale * (dist / pinch.dist));
        return;
      }
      if (pointers.size === 1 && swipe && (scale > minScale() + 0.02 || overflowed())) {
        swipe.pan = true;
        tx += e.clientX - prev.x;
        ty += e.clientY - prev.y;
        clampPan();
        applyTransform();
      }
    });
    function endPointer(e) {
      var start = swipe;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size > 0) {
        if (swipe) swipe.pan = true;
        return;
      }
      if (start && !start.pan) {
        var dx = e.clientX - start.x;
        var dy = e.clientY - start.y;
        if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.2 && Date.now() - start.t < 900) {
          step(dx < 0 ? 1 : -1);
        }
      }
      swipe = null;
    }
    vp.addEventListener("pointerup", endPointer);
    vp.addEventListener("pointercancel", endPointer);
    vp.addEventListener("wheel", function (e) {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, scale * Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    vp.addEventListener("dblclick", function () { resetView(); });
    vp.addEventListener("touchmove", function (e) {
      if (pointers.size) e.preventDefault();
    }, { passive: false });
  }

  function syncCanvas(reset) {
    var d = currentDesign();
    if (!d) return;
    var spec = artSpec(d, data.sets[state.set]);
    var canvas = document.getElementById("canvas");
    if (!canvas) return;
    if (shown !== spec.key) {
      shown = spec.key;
      canvas.innerHTML = spec.html;
    }
    if (reset) resetView();
    else {
      layoutCanvas();
      clampPan();
      applyTransform();
    }
  }

  function updateModeUI() {
    document.querySelectorAll("[data-mode]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-mode") === state.mode ? "true" : "false");
    });
    var help = document.getElementById("mode-help");
    if (help) help.textContent = MODE_HELP[state.mode] || "";
    var actual = document.getElementById("actual");
    if (actual) actual.setAttribute("aria-pressed", state.actual ? "true" : "false");
    var cal = document.getElementById("cal-panel");
    if (cal) cal.hidden = !state.actual;
  }

  function updateEvalBits() {
    var d = currentDesign();
    var mount = document.getElementById("eval-mount");
    if (d && mount) mount.innerHTML = evalMarkup(d.id);
  }

  function inspectMarkup(d) {
    var list = navList();
    var index = 0;
    for (var i = 0; i < list.length; i++) if (list[i].id === d.id) index = i;
    var modes = [
      ["trim", "Trim"],
      ["bleed", "Bleed"],
      ["guides", "Guides"],
      ["sheet", "Sheet"],
      ["card", "Card"]
    ].map(function (pair) {
      var on = state.mode === pair[0];
      return '<button type="button" data-mode="' + pair[0] + '" aria-pressed="' + (on ? "true" : "false") + '">' + pair[1] + "</button>";
    }).join("");
    return '<article class="inspect" data-id="' + d.id + '">' +
      '<header class="inspect-head"><p class="num">' + esc(d.number) + " / " + list.length + "</p><h2>" + esc(d.name) + "</h2><p class=\"concept\">" + esc(d.description) + "</p></header>" +
      '<div class="viewer"><button type="button" class="nav prev" data-step="-1" aria-label="Previous design">‹</button>' +
      '<div class="viewport" id="viewport"><div class="canvas" id="canvas"></div></div>' +
      '<button type="button" class="nav next" data-step="1" aria-label="Next design">›</button></div>' +
      '<div class="modes" role="group" aria-label="Artwork view">' + modes + "</div>" +
      '<p class="mode-help" id="mode-help"></p>' +
      '<div class="tool-row"><button type="button" id="actual" aria-pressed="' + (state.actual ? "true" : "false") + '">Actual size</button>' +
      '<button type="button" id="reset-view" hidden>Reset view</button></div>' +
      '<div class="cal-panel" id="cal-panel"' + (state.actual ? "" : " hidden") + ">" +
        "<p>Actual size uses CSS inches, and screens differ. Match the bar to a credit card, 3.37 in wide.</p>" +
        '<div class="cal-scroll"><div class="credit" role="img" aria-label="Credit card width guide"></div></div>' +
        '<label>Calibration <output id="cal-val">' + state.cal.toFixed(2) + '</output><input id="cal" type="range" min="0.6" max="1.7" step="0.01" value="' + state.cal + '" aria-label="Screen calibration"></label>' +
      "</div>" +
      '<div id="eval-mount">' + evalMarkup(d.id) + "</div></article>";
  }

  function renderInspect() {
    var d = currentDesign();
    if (!d) {
      state.view = "gallery";
      renderGallery();
      return;
    }
    var shellKey = state.set + ":" + d.id;
    if (inspectShell !== shellKey) {
      inspectShell = shellKey;
      shown = "";
      app.innerHTML = inspectMarkup(d);
      bindViewer(document.getElementById("viewport"));
      syncCanvas(true);
    }
    updateModeUI();
    updateEvalBits();
  }

  function step(dir) {
    var list = navList();
    if (!list.length) return;
    var i = 0;
    for (var n = 0; n < list.length; n++) if (list[n].id === state.id) i = n;
    var next = list[(i + dir + list.length) % list.length];
    state.id = next.id;
    inspectShell = "";
    shown = "";
    render();
    writeUrl(false);
  }

  function togglePick(id) {
    var list = state.picks[state.set];
    var i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= 4) {
      toast("Pick up to 4 designs.");
      return;
    } else list.push(id);
    render();
    if (state.view === "compare") writeUrl(false);
  }

  function summaryText() {
    var lines = ["Mafiette Sticker Lab", ""];
    var any = false;
    ["r2", "wide", "tall"].forEach(function (key) {
      var set = data.sets[key];
      set.designs.forEach(function (d) {
        var e = ev(d.id);
        if (!e.rating && !e.favorite && !String(e.notes).trim() && !e.dismissed) return;
        any = true;
        lines.push(set.label + " — " + d.number + " " + d.name);
        lines.push("Rating: " + (e.rating ? e.rating + "/5" : "unrated"));
        lines.push("Favorite: " + (e.favorite ? "yes" : "no"));
        lines.push("Dismissed: " + (e.dismissed ? "yes" : "no"));
        lines.push("Notes: " + (String(e.notes).trim() || "—"));
        lines.push("");
      });
    });
    if (!any) return "Mafiette Sticker Lab\n\nNo ratings, favorites, notes, or dismissed designs yet.\n";
    return lines.join("\n").replace(/\n+$/, "\n");
  }

  function copySummary() {
    var text = summaryText();
    var done = function () { toast("Summary copied"); };
    var fail = function () { toast("Could not copy"); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        fallbackCopy(text) ? done() : fail();
      });
    } else if (!fallbackCopy(text)) fail();
    else done();
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return ok;
  }

  app.addEventListener("click", function (e) {
    var star = e.target.closest("[data-star]");
    if (star) {
      var holder = star.closest("[data-id]");
      var id = holder ? holder.getAttribute("data-id") : state.id;
      var n = Number(star.getAttribute("data-star"));
      setEv(id, { rating: ev(id).rating === n ? 0 : n });
      if (state.view === "inspect") updateEvalBits();
      else render();
      return;
    }
    var heart = e.target.closest("[data-heart]");
    if (heart) {
      var hid = heart.getAttribute("data-heart");
      setEv(hid, { favorite: !ev(hid).favorite });
      if (state.view === "inspect") updateEvalBits();
      else render();
      return;
    }
    var dismiss = e.target.closest("[data-dismiss]");
    if (dismiss) {
      var did = dismiss.getAttribute("data-dismiss");
      var now = !ev(did).dismissed;
      setEv(did, { dismissed: now });
      toast(now ? "Dismissed" : "Restored");
      if (state.view === "inspect") updateEvalBits();
      else render();
      return;
    }
    var pick = e.target.closest("[data-pick]");
    if (pick) {
      togglePick(pick.getAttribute("data-pick"));
      return;
    }
    var open = e.target.closest("[data-open]");
    if (open) {
      state.view = "inspect";
      state.id = open.getAttribute("data-open");
      state.mode = "trim";
      state.actual = false;
      inspectShell = "";
      shown = "";
      render();
      writeUrl(true);
      return;
    }
    var modeBtn = e.target.closest("[data-mode]");
    if (modeBtn && state.view === "inspect") {
      state.mode = modeBtn.getAttribute("data-mode");
      updateModeUI();
      syncCanvas(true);
      writeUrl(false);
      return;
    }
    if (e.target.closest("#actual")) {
      state.actual = !state.actual;
      updateModeUI();
      resetView();
      writeUrl(false);
      return;
    }
    if (e.target.closest("#reset-view")) {
      resetView();
      return;
    }
    var stepBtn = e.target.closest("[data-step]");
    if (stepBtn) {
      step(Number(stepBtn.getAttribute("data-step")));
      return;
    }
    if (e.target.closest("[data-go-compare]")) {
      state.view = "compare";
      render();
      writeUrl(true);
      return;
    }
    if (e.target.closest("[data-clear-picks]")) {
      state.picks[state.set] = [];
      render();
      return;
    }
    if (e.target.closest("[data-view-jump]")) {
      state.view = "gallery";
      render();
      writeUrl(true);
      return;
    }
    if (e.target.id === "fav-only") {
      state.favOnly = !state.favOnly;
      render();
      return;
    }
    if (e.target.id === "show-dismissed") {
      state.showDismissed = !state.showDismissed;
      render();
    }
  });

  app.addEventListener("input", function (e) {
    if (e.target.id === "cal") {
      state.cal = Number(e.target.value);
      document.documentElement.style.setProperty("--cal", String(state.cal));
      try { localStorage.setItem("mafiette-cal", String(state.cal)); } catch (err) {}
      var out = document.getElementById("cal-val");
      if (out) out.textContent = state.cal.toFixed(2);
      if (state.actual) resetView();
      return;
    }
    if (e.target.hasAttribute("data-notes")) {
      setEv(e.target.getAttribute("data-notes"), { notes: e.target.value });
    }
  });

  document.querySelectorAll("[data-group]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = btn.getAttribute("data-group");
      if (next === state.group) return;
      state.group = next;
      inspectShell = "";
      render();
      writeUrl(false);
    });
  });

  document.querySelectorAll("[data-set-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = btn.getAttribute("data-set-btn");
      if (next === state.set) return;
      state.set = next;
      document.documentElement.setAttribute("data-set", next);
      if (state.view === "inspect" && !currentDesign()) {
        state.view = "gallery";
        state.id = null;
      }
      inspectShell = "";
      shown = "";
      render();
      writeUrl(true);
    });
  });

  document.querySelectorAll("[data-view-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var view = btn.getAttribute("data-view-btn");
      if (view === "inspect" && !currentDesign()) state.id = designs()[0].id;
      state.view = view;
      inspectShell = "";
      shown = "";
      render();
      writeUrl(true);
    });
  });

  document.getElementById("export").addEventListener("click", function () {
    if (data) copySummary();
  });

  window.addEventListener("popstate", function () {
    applySearch(location.search);
    inspectShell = "";
    shown = "";
    render();
  });

  window.addEventListener("resize", function () {
    if (state.view === "inspect") {
      layoutCanvas();
      clampPan();
      applyTransform();
    }
  });

  window.addEventListener("keydown", function (e) {
    if (state.view !== "inspect") return;
    if (e.target.closest("textarea, input")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  });

  fetch("mockups/manifest.json")
    .then(function (r) { if (!r.ok) throw new Error("manifest"); return r.json(); })
    .then(function (json) {
      data = json;
      applySearch(location.search);
      render();
      writeUrl(false);
    })
    .catch(function () {
      app.innerHTML = '<p class="empty">Could not load the sticker catalog.</p>';
    });
})();
