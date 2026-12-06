(function () {
  var root = document.documentElement;
  var card = document.getElementById("card");
  var hint = document.getElementById("hint");
  var buttons = document.querySelectorAll(".front-toggle button");
  var photo = card.querySelector(".photo");
  var comic = card.querySelector(".comic");
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var angle = 0;
  var tracking = false;
  var pointerId = null;
  var startX = 0;
  var startY = 0;
  var startAngle = 0;
  var axis = null;

  function reduced() {
    return motion.matches;
  }

  function facingBack(deg) {
    var norm = ((deg % 360) + 360) % 360;
    return norm > 90 && norm < 270;
  }

  function visualAngle() {
    if (reduced()) return card.classList.contains("is-back") ? 180 : 0;
    var tr = getComputedStyle(card).transform;
    if (!tr || tr === "none") return 0;
    var m3 = tr.match(/matrix3d\(([^)]+)\)/);
    if (m3) {
      var p = m3[1].split(",").map(Number);
      return Math.atan2(p[8], p[0]) * 180 / Math.PI;
    }
    var m2 = tr.match(/matrix\(([^)]+)\)/);
    if (m2) {
      var q = m2[1].split(",").map(Number);
      return Math.atan2(q[1], q[0]) * 180 / Math.PI;
    }
    return angle;
  }

  function updateAria(deg) {
    var back = facingBack(deg);
    card.classList.toggle("is-back", back);
    card.setAttribute("aria-pressed", back ? "true" : "false");
    card.setAttribute(
      "aria-label",
      back
        ? "Mafiette trading card, showing the back. Activate to flip to the front."
        : "Mafiette trading card, showing the front. Activate to flip to the back."
    );
  }

  function updateShine(deg) {
    var norm = ((deg % 360) + 360) % 360;
    card.style.setProperty("--shine-x", (18 + (norm / 360) * 70) + "%");
  }

  function paint(deg, animate) {
    angle = deg;
    updateShine(deg);
    updateAria(deg);
    if (reduced()) {
      card.style.transform = "";
      return;
    }
    if (animate) {
      var from = visualAngle();
      var ms = Math.round(Math.max(180, Math.min(640, Math.abs(deg - from) / 180 * 560)));
      card.style.setProperty("--flip-ms", ms + "ms");
      card.classList.remove("is-dragging");
      void card.offsetWidth;
    } else {
      card.classList.add("is-dragging");
    }
    card.style.transform = "rotateY(" + deg + "deg)";
  }

  function normalize() {
    var norm = ((angle % 360) + 360) % 360;
    if (Math.abs(norm - angle) < 0.5) return;
    card.classList.add("is-dragging");
    angle = norm;
    card.style.transform = "rotateY(" + norm + "deg)";
    updateShine(norm);
    void card.offsetWidth;
    card.classList.remove("is-dragging");
  }

  card.addEventListener("transitionend", function (ev) {
    if (ev.target !== card || ev.propertyName !== "transform") return;
    if (card.classList.contains("is-dragging")) return;
    normalize();
  });

  function hideHint() {
    hint.classList.add("is-hidden");
  }

  function flip() {
    hideHint();
    if (reduced()) {
      var back = !card.classList.contains("is-back");
      card.classList.toggle("is-back", back);
      angle = back ? 180 : 0;
      updateAria(angle);
      return;
    }
    var base = Math.round(visualAngle() / 180) * 180;
    paint(base + 180, true);
  }

  function onDown(e) {
    if (e.button != null && e.button !== 0) return;
    if (e.isPrimary === false) return;
    tracking = true;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    axis = null;
    startAngle = reduced() ? (card.classList.contains("is-back") ? 180 : 0) : visualAngle();
    angle = startAngle;
  }

  function lockHorizontal(e) {
    if (!reduced()) {
      startAngle = visualAngle();
      angle = startAngle;
      card.classList.add("is-dragging");
      card.style.transform = "rotateY(" + startAngle + "deg)";
    }
    root.classList.add("is-card-drag");
    hideHint();
    try { card.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function onMove(e) {
    if (!tracking || e.pointerId !== pointerId) return;
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    if (!axis) {
      if (Math.hypot(dx, dy) < 8) return;
      axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? "x" : "y";
      if (axis === "y") return;
      lockHorizontal(e);
    }
    if (axis !== "x" || reduced()) return;
    var width = card.offsetWidth || 1;
    paint(startAngle + (-dx / width) * 180, false);
  }

  function onUp(e) {
    if (!tracking || e.pointerId !== pointerId) return;
    var x = typeof e.clientX === "number" ? e.clientX : startX;
    var y = typeof e.clientY === "number" ? e.clientY : startY;
    var dx = x - startX;
    var dy = y - startY;
    var locked = axis;
    tracking = false;
    pointerId = null;
    axis = null;
    root.classList.remove("is-card-drag");
    if (locked === "y") return;
    if (Math.hypot(dx, dy) < 14) {
      flip();
      return;
    }
    hideHint();
    if (reduced()) {
      if (Math.abs(dx) > (card.offsetWidth || 1) * 0.2) flip();
      return;
    }
    paint(Math.round(angle / 180) * 180, true);
  }

  card.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  document.addEventListener("touchmove", function (e) {
    if (root.classList.contains("is-card-drag")) e.preventDefault();
  }, { passive: false });

  card.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      flip();
    }
  });

  card.addEventListener("dragstart", function (e) {
    e.preventDefault();
  });

  function setFront(mode, persist) {
    var front = mode === "comic" ? "comic" : "photo";
    root.setAttribute("data-front", front);
    buttons.forEach(function (btn) {
      var on = btn.getAttribute("data-front") === front;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (photo) photo.setAttribute("aria-hidden", front === "photo" ? "false" : "true");
    if (comic) comic.setAttribute("aria-hidden", front === "comic" ? "false" : "true");
    if (persist) {
      try { localStorage.setItem("mafiette-front", front); } catch (err) {}
    }
  }

  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      setFront(btn.getAttribute("data-front"), true);
    });
  });

  setFront(root.getAttribute("data-front") === "comic" ? "comic" : "photo", false);

  if (!reduced()) {
    card.style.transform = "rotateY(0deg)";
    updateShine(0);
  }
  updateAria(0);

  motion.addEventListener("change", function () {
    if (reduced()) {
      var back = facingBack(visualAngle());
      card.style.transform = "";
      card.classList.toggle("is-back", back);
      angle = back ? 180 : 0;
      updateAria(angle);
    } else {
      var showBack = card.classList.contains("is-back");
      angle = showBack ? 180 : 0;
      card.style.transform = "rotateY(" + angle + "deg)";
      updateShine(angle);
    }
  });

  Array.prototype.forEach.call(card.querySelectorAll("img"), function (img) {
    if (img.decode) img.decode().catch(function () {});
  });
})();
