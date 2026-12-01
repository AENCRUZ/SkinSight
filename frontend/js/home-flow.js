/*
 * SKINSIGHT — "How it works" steps on the home page.
 * At phone widths (<= 600px) css/home.css turns the four steps into a horizontal
 * scroll-snap row. This script only keeps the step dots in sync with the scroll
 * position and lets the dots (and the arrow keys) move between steps.
 * Wider screens keep the static grid; the dots are hidden there and nothing here runs.
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var list = document.querySelector(".home-flow");
    var dotsWrap = document.querySelector(".home-flow-dots");
    if (!list || !dotsWrap) return;

    var steps = Array.prototype.slice.call(list.querySelectorAll(".home-flow-step"));
    var dots = Array.prototype.slice.call(dotsWrap.querySelectorAll(".home-flow-dot"));
    if (!steps.length || steps.length !== dots.length) return;

    var mobile = window.matchMedia("(max-width: 600px)");
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var current = 0;

    function setCurrent(i) {
      current = i;
      dots.forEach(function (d, n) {
        if (n === i) d.setAttribute("aria-current", "step");
        else d.removeAttribute("aria-current");
      });
    }

    function goTo(i) {
      i = Math.max(0, Math.min(steps.length - 1, i));
      var left = steps[i].offsetLeft - steps[0].offsetLeft;
      list.scrollTo({ left: left, behavior: reduceMotion.matches ? "auto" : "smooth" });
      setCurrent(i);
    }

    // The step whose left edge is closest to the scroller's left edge is the current one.
    // (Four items, so this runs directly in the scroll handler; no frame scheduling needed.)
    function onScroll() {
      var base = steps[0].offsetLeft;
      var best = 0, bestDist = Infinity;
      steps.forEach(function (s, n) {
        var d = Math.abs(s.offsetLeft - base - list.scrollLeft);
        if (d < bestDist) { bestDist = d; best = n; }
      });
      if (best !== current) setCurrent(best);
    }

    dots.forEach(function (d, n) {
      d.addEventListener("click", function () { goTo(n); });
    });

    list.addEventListener("scroll", onScroll, { passive: true });

    // Keyboard: the row is focusable at phone widths, so Left/Right move one step.
    list.addEventListener("keydown", function (e) {
      if (!mobile.matches) return;
      if (e.key === "ArrowRight") { e.preventDefault(); goTo(current + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goTo(current - 1); }
    });

    function applyMode() {
      if (mobile.matches) {
        list.setAttribute("tabindex", "0");
        list.setAttribute("aria-label", "How it works, 4 steps. Use the left and right arrow keys or swipe to move between steps.");
        onScroll();
      } else {
        list.removeAttribute("tabindex");
        list.removeAttribute("aria-label");
      }
    }
    applyMode();
    if (mobile.addEventListener) mobile.addEventListener("change", applyMode);
    else if (mobile.addListener) mobile.addListener(applyMode);
  });
})();
