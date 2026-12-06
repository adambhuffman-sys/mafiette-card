(function () {
  var root = document.documentElement;
  var pos = document.getElementById("pos");
  var fs = document.getElementById("fs");
  var enterIcon = fs.querySelector(".icon-enter");
  var exitIcon = fs.querySelector(".icon-exit");
  var count = 12;
  var settleTimer = 0;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  function scroller() {
    return document.getElementById("reel");
  }

  function step() {
    var slide = document.querySelector(".slide");
    return slide ? slide.offsetHeight : window.innerHeight;
  }

  function logical(index) {
    if (index <= 0) return count;
    if (index >= count + 1) return 1;
    return index;
  }

  function currentIndex() {
    var h = step();
    if (!h) return 1;
    return Math.round(scroller().scrollTop / h);
  }

  function paintPos() {
    shown = logical(currentIndex());
    pos.textContent = shown + " / " + count;
  }

  function jumpTo(top) {
    var el = scroller();
    el.classList.add("no-snap");
    el.scrollTop = top;
    requestAnimationFrame(function () {
      el.classList.remove("no-snap");
      paintPos();
    });
  }

  function settle() {
    var h = step();
    if (!h) return;
    var el = scroller();
    var y = el.scrollTop;
    var index = Math.round(y / h);
    if (Math.abs(y - index * h) > 4) return;
    if (index === 0) jumpTo(count * h);
    else if (index === count + 1) jumpTo(h);
    else paintPos();
  }

  function onScroll() {
    paintPos();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(settle, 90);
  }

  function go(delta) {
    var h = step();
    var el = scroller();
    var index = Math.round(el.scrollTop / h);
    el.scrollTo({ top: (index + delta) * h, behavior: reduced ? "auto" : "smooth" });
  }

  var shown = 1;

  function placeStart() {
    if (scroller().scrollTop > 2) return;
    var h = step();
    if (!h) return;
    scroller().scrollTop = h;
    paintPos();
  }

  scroller().addEventListener("scroll", onScroll, { passive: true });
  scroller().addEventListener("scrollend", settle);
  window.addEventListener("resize", function () {
    var h = step();
    if (!h) return;
    scroller().scrollTop = shown * h;
    paintPos();
  });

  window.addEventListener("keydown", function (e) {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.target && e.target.closest && e.target.closest("button, a, input, textarea")) return;
    if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") {
      e.preventDefault();
      go(1);
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      e.preventDefault();
      go(-1);
    }
  });

  var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (fine && !reduced) {
    document.querySelectorAll(".stage").forEach(function (stage) {
      var sticker = stage.querySelector(".sticker");
      stage.addEventListener("pointermove", function (e) {
        var r = stage.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        sticker.style.setProperty("--ry", (x * 7).toFixed(2) + "deg");
        sticker.style.setProperty("--rx", (-y * 5).toFixed(2) + "deg");
      });
      stage.addEventListener("pointerleave", function () {
        sticker.style.setProperty("--ry", "0deg");
        sticker.style.setProperty("--rx", "0deg");
      });
    });
  }

  if (!reduced) {
    var ticking = false;
    scroller().addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        var h = step() || 1;
        document.querySelectorAll(".slide").forEach(function (slide) {
          var sticker = slide.querySelector(".sticker");
          var delta = slide.getBoundingClientRect().top / h;
          sticker.style.setProperty("--py", (delta * 16).toFixed(1) + "px");
        });
      });
    }, { passive: true });
  }

  function iosWebKit() {
    var ua = navigator.userAgent || "";
    return /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function chromeHidden() {
    return root.classList.contains("immersive") || !!document.fullscreenElement;
  }

  function syncIcon() {
    var on = chromeHidden();
    fs.setAttribute("aria-pressed", on ? "true" : "false");
    fs.setAttribute("aria-label", on ? "Exit fullscreen" : "Enter fullscreen");
    enterIcon.hidden = on;
    exitIcon.hidden = !on;
  }

  fs.addEventListener("click", function () {
    if (!iosWebKit() && root.requestFullscreen && document.fullscreenEnabled !== false) {
      var run = document.fullscreenElement
        ? document.exitFullscreen()
        : root.requestFullscreen();
      Promise.resolve(run).then(syncIcon).catch(function () {
        root.classList.toggle("immersive");
        syncIcon();
      });
      return;
    }
    root.classList.toggle("immersive");
    syncIcon();
  });

  document.addEventListener("fullscreenchange", syncIcon);

  placeStart();
  window.addEventListener("load", placeStart);
})();
