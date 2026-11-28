/* ==========================================================================
   SKINSIGHT — Floating sample messages (ai-assistant-intro.html hero)

   - Hovering or focusing a sample message makes the assistant bubble
     "type" the follow-up question it would ask, then settles back.
   - Bubbles drift slightly with the pointer (depth parallax).
   - Each sample is a plain link to ai-chat.html?prompt=..., which pre-fills
     the message box (see initComposer in js/chat-ui.js). Nothing is sent.
   ========================================================================== */
(function () {
  "use strict";

  var root = document.querySelector("[data-hero-msgs]");
  if (!root) return;

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var bot = root.querySelector(".hero-msg--bot");
  var replyEl = root.querySelector("[data-hero-reply]");
  var samples = root.querySelectorAll(".hero-msg--user");
  var defaultReply = replyEl ? replyEl.textContent : "";
  var current = defaultReply, typingTimer = 0, resetTimer = 0;

  function say(text) {
    if (!replyEl || text === current) return;
    current = text;
    clearTimeout(typingTimer);
    if (reduce) { replyEl.textContent = text; return; }
    bot.classList.add("is-typing");
    typingTimer = setTimeout(function () {
      replyEl.textContent = text;
      bot.classList.remove("is-typing");
    }, 520);
  }

  Array.prototype.forEach.call(samples, function (el) {
    function enter() { clearTimeout(resetTimer); say(el.getAttribute("data-reply")); }
    function leave() {
      clearTimeout(resetTimer);
      resetTimer = setTimeout(function () { say(defaultReply); }, 1600);
    }
    el.addEventListener("pointerenter", enter);
    el.addEventListener("focus", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("blur", leave);
  });

  /* pointer parallax (desktop only) */
  if (reduce) return;
  var hero = root.closest(".intro-hero") || document.body;
  var bubbles = root.querySelectorAll(".hero-msg");
  var fine = window.matchMedia("(hover: hover) and (min-width: 901px)");
  var raf = 0, nx = 0, ny = 0;

  function apply() {
    raf = 0;
    Array.prototype.forEach.call(bubbles, function (b, i) {
      var depth = 6 + (i % 3) * 5; // px of travel
      b.style.setProperty("--px", (nx * depth).toFixed(1) + "px");
      b.style.setProperty("--py", (ny * depth).toFixed(1) + "px");
    });
  }
  hero.addEventListener("pointermove", function (e) {
    if (!fine.matches) return;
    nx = e.clientX / window.innerWidth - 0.5;
    ny = e.clientY / window.innerHeight - 0.5;
    if (!raf) raf = requestAnimationFrame(apply);
  });
  hero.addEventListener("pointerleave", function () {
    nx = ny = 0;
    if (!raf) raf = requestAnimationFrame(apply);
  });
})();
