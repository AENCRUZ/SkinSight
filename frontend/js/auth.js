/*
 * SKINSIGHT — Supabase Authentication & UI
 * Handles Sign Up, Login (Email + Google OAuth), Forgot Password,
 * and Navbar Session Management.
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    initPasswordToggles();
    initAuthForms();
    initGoogleOAuth();
    carryNextToSwitchLinks();
    initAuthNavbar();
    handleOAuthRedirect();
    checkPasswordResetPage();
  });

  // Password show/hide
  function initPasswordToggles() {
    var toggles = document.querySelectorAll("[data-toggle-password]");
    Array.prototype.forEach.call(toggles, function (btn) {
      btn.addEventListener("click", function () {
        var targetId = btn.getAttribute("data-toggle-password");
        var input = document.getElementById(targetId);
        if (!input) return;
        var showing = input.type === "text";
        input.type = showing ? "password" : "text";
        btn.classList.toggle("is-visible", !showing);
        btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      });
    });
  }

  // Helper to display feedback notices
  var ICONS = {
    danger: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    success: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    warning: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>'
  };

  function showNotice(form, type, message) {
    var note = form.querySelector("[data-auth-note]");
    if (!note) return;

    note.classList.remove("danger", "success", "warning", "strong");
    note.classList.add(type, "show");

    var iconHtml = ICONS[type] || ICONS.info;
    note.innerHTML = iconHtml + "<span>" + escapeHtml(message) + "</span>";
  }

  function escapeHtml(str) {
    var div = document.createElement("div");
    div.innerText = str;
    return div.innerHTML;
  }

  function setButtonLoading(button, isLoading, loadingText, defaultText) {
    if (!button) return;
    button.disabled = isLoading;
    button.innerText = isLoading ? loadingText : defaultText;
  }

  // Authentication Forms (Email/Password)
  function initAuthForms() {
    var authForms = document.querySelectorAll("[data-auth-form]");
    if (!authForms.length) return;

    Array.prototype.forEach.call(authForms, function (form) {
      form.addEventListener("submit", async function (e) {
        e.preventDefault();

        if (!form.checkValidity()) {
          form.reportValidity();
          return;
        }

        if (typeof isSupabaseConfigured === "function" && !isSupabaseConfigured()) {
          showNotice(
            form,
            "warning",
            "Supabase keys are not set yet. Please paste your URL and Anon Key in js/supabase-config.js."
          );
          return;
        }

        if (!window.supabaseClient) {
          showNotice(form, "danger", "Supabase client failed to initialize.");
          return;
        }

        var signupEmail = document.getElementById("signup-email");
        var loginEmail = document.getElementById("login-email");
        var resetEmail = document.getElementById("reset-email");
        var updatePassword = document.getElementById("update-password");

        if (signupEmail) {
          await handleSignUp(form);
        } else if (loginEmail) {
          await handleLogin(form);
        } else if (resetEmail) {
          await handleForgotPassword(form);
        } else if (updatePassword) {
          await handleUpdatePassword(form);
        }
      });
    });
  }

  // Handle Sign Up
  async function handleSignUp(form) {
    var nameInput = document.getElementById("signup-name");
    var emailInput = document.getElementById("signup-email");
    var passwordInput = document.getElementById("signup-password");
    var confirmInput = document.getElementById("signup-confirm");
    var termsInput = document.getElementById("signup-terms");
    var submitBtn = form.querySelector('button[type="submit"]');

    var name = nameInput ? nameInput.value.trim() : "";
    var email = emailInput ? emailInput.value.trim() : "";
    var password = passwordInput ? passwordInput.value : "";
    var confirmPassword = confirmInput ? confirmInput.value : "";

    if (password.length < 8) {
      showNotice(form, "danger", "Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      showNotice(form, "danger", "Passwords do not match. Please re-enter.");
      return;
    }

    if (termsInput && !termsInput.checked) {
      showNotice(form, "danger", "Please agree to the Terms of Use before continuing.");
      return;
    }

    var originalText = submitBtn.innerText;
    setButtonLoading(submitBtn, true, "Creating Account...", originalText);

    try {
      var response = await window.supabaseClient.auth.signUp({
        email: email,
        password: password,
        options: {
          data: {
            display_name: name
          }
        }
      });

      if (response.error) {
        showNotice(form, "danger", response.error.message);
        setButtonLoading(submitBtn, false, "", originalText);
        return;
      }

      if (response.data && response.data.session) {
        if (response.data.user) {
          saveCachedUser(getUserData(response.data.user));
        }
        showNotice(form, "success", "Account created successfully! Redirecting...");
        setTimeout(function () {
          window.location.href = getNextPage();
        }, 1200);
      } else {
        showNotice(
          form,
          "success",
          "Account registered! If confirmation is enabled in Supabase, please check your email inbox to verify."
        );
        setTimeout(function () {
          var carried = getNextFromUrl();
          window.location.href = "login.html" + (carried ? "?next=" + encodeURIComponent(carried) : "");
        }, 3000);
      }
    } catch (err) {
      showNotice(form, "danger", err.message || "An unexpected error occurred.");
      setButtonLoading(submitBtn, false, "", originalText);
    }
  }

  // Handle Log In
  async function handleLogin(form) {
    var emailInput = document.getElementById("login-email");
    var passwordInput = document.getElementById("login-password");
    var rememberInput = document.getElementById("login-remember");
    var submitBtn = form.querySelector('button[type="submit"]');

    var email = emailInput ? emailInput.value.trim() : "";
    var password = passwordInput ? passwordInput.value : "";
    var rememberMe = rememberInput ? rememberInput.checked : false;

    // Save remember preference BEFORE signing in so Supabase storage adapter directs to localStorage or sessionStorage
    try {
      if (rememberMe) {
        localStorage.setItem("skinsight_remember_me", "true");
      } else {
        localStorage.removeItem("skinsight_remember_me");
      }
    } catch (e) {}

    var originalText = submitBtn.innerText;
    setButtonLoading(submitBtn, true, "Logging In...", originalText);

    try {
      var response = await window.supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
      });

      if (response.error) {
        showNotice(form, "danger", response.error.message);
        setButtonLoading(submitBtn, false, "", originalText);
        return;
      }

      if (response.data && response.data.user) {
        saveCachedUser(getUserData(response.data.user));
      }

      showNotice(form, "success", "Welcome back! Redirecting...");
      setTimeout(function () {
        window.location.href = getNextPage();
      }, 1000);
    } catch (err) {
      showNotice(form, "danger", err.message || "An unexpected error occurred.");
      setButtonLoading(submitBtn, false, "", originalText);
    }
  }

  function getAppUrl(page) {
    var path = window.location.pathname;
    var basePath = path.substring(0, path.lastIndexOf("/") + 1);
    return window.location.origin + basePath + page;
  }

  // ---- Post-login destination (?next=) ----
  // Only exact file names from this allowlist are honoured. Login, signup, reset-password and forgot-password are
  // deliberately absent so ?next= can never create a redirect loop; anything else (other sites, paths, unknown
  // pages, empty values) falls back to index.html. Keep in sync with NEXT_PAGES in login-gate.js.
  var NEXT_PAGES = [
    "index.html", "ai-assistant-intro.html", "ai-chat.html", "clinic-finder.html", "clinic-details.html",
    "no-clinic-available.html", "consultation-summary.html", "about.html",
    "medication-tracker.html", "medication-history.html", "add-medication.html"
  ];
  var NEXT_STORAGE_KEY = "skinsight_next";
  var NEXT_TTL_MS = 10 * 60 * 1000;

  function sanitizeNext(page) {
    return typeof page === "string" && NEXT_PAGES.indexOf(page) !== -1 ? page : null;
  }

  function getNextFromUrl() {
    try { return sanitizeNext(new URLSearchParams(window.location.search).get("next")); } catch (e) { return null; }
  }

  function getNextPage() {
    return getNextFromUrl() || "index.html";
  }

  // Google sign-in leaves the site and comes back to index.html (the redirect URL registered in Supabase is not
  // changed), so the destination is remembered for this tab and used when the session is established.
  function rememberNextForOAuth() {
    try {
      var next = getNextFromUrl();
      if (next) sessionStorage.setItem(NEXT_STORAGE_KEY, JSON.stringify({ page: next, t: Date.now() }));
      else sessionStorage.removeItem(NEXT_STORAGE_KEY);
    } catch (e) { }
  }

  function consumeRememberedNext() {
    var page = null;
    try {
      var raw = sessionStorage.getItem(NEXT_STORAGE_KEY);
      sessionStorage.removeItem(NEXT_STORAGE_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (data && typeof data.t === "number" && Date.now() - data.t < NEXT_TTL_MS) page = sanitizeNext(data.page);
    } catch (e) { }
    return page || "index.html";
  }

  // Keep ?next= when switching between the login and signup pages
  function carryNextToSwitchLinks() {
    var next = getNextFromUrl();
    if (!next) return;
    var links = document.querySelectorAll('.auth-switch a[href="login.html"], .auth-switch a[href="signup.html"]');
    Array.prototype.forEach.call(links, function (a) {
      a.setAttribute("href", a.getAttribute("href") + "?next=" + encodeURIComponent(next));
    });
  }

  // Handle Forgot Password
  async function handleForgotPassword(form) {
    var emailInput = document.getElementById("reset-email");
    var submitBtn = form.querySelector('button[type="submit"]');

    var email = emailInput ? emailInput.value.trim() : "";
    var originalText = submitBtn.innerText;
    setButtonLoading(submitBtn, true, "Sending Link...", originalText);

    try {
      var response = await window.supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: getAppUrl("reset-password.html")
      });

      if (response.error) {
        showNotice(form, "danger", response.error.message);
        setButtonLoading(submitBtn, false, "", originalText);
        return;
      }

      var successBlock = form.parentElement.querySelector("[data-auth-success]");
      if (successBlock) {
        form.style.display = "none";
        successBlock.classList.add("show");
      } else {
        showNotice(form, "success", "Password reset link sent to your email!");
      }
    } catch (err) {
      showNotice(form, "danger", err.message || "An unexpected error occurred.");
      setButtonLoading(submitBtn, false, "", originalText);
    }
  }

  // Handle Update Password (from recovery link)
  async function handleUpdatePassword(form) {
    var passwordInput = document.getElementById("update-password");
    var confirmInput = document.getElementById("update-confirm");
    var submitBtn = form.querySelector('button[type="submit"]');

    var password = passwordInput ? passwordInput.value : "";
    var confirmPassword = confirmInput ? confirmInput.value : "";

    if (password.length < 8) {
      showNotice(form, "danger", "Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      showNotice(form, "danger", "Passwords do not match. Please re-enter.");
      return;
    }

    var originalText = submitBtn.innerText;
    setButtonLoading(submitBtn, true, "Updating Password...", originalText);

    try {
      var response = await window.supabaseClient.auth.updateUser({
        password: password
      });

      if (response.error) {
        showNotice(form, "danger", response.error.message || "Failed to update password.");
        setButtonLoading(submitBtn, false, "", originalText);
        return;
      }

      saveCachedUser(null);
      try {
        sessionStorage.clear();
      } catch (e) { }
      try {
        await window.supabaseClient.auth.signOut();
      } catch (signOutErr) { }

      form.style.display = "none";
      var successBlock = form.parentElement.querySelector("[data-auth-success]");
      if (successBlock) {
        successBlock.style.display = "block";
        successBlock.classList.add("show");
      } else {
        showNotice(form, "success", "Password updated successfully! Please log in.");
      }
    } catch (err) {
      showNotice(form, "danger", err.message || "An unexpected error occurred.");
      setButtonLoading(submitBtn, false, "", originalText);
    }
  }

  // Google OAuth Sign-In

  function initGoogleOAuth() {
    var googleBtns = document.querySelectorAll("[data-google-login]");
    if (!googleBtns.length) return;

    Array.prototype.forEach.call(googleBtns, function (btn) {
      btn.addEventListener("click", async function (e) {
        e.preventDefault();

        if (typeof isSupabaseConfigured === "function" && !isSupabaseConfigured()) {
          alert("Supabase keys are not set yet. Please configure js/supabase-config.js first.");
          return;
        }

        if (!window.supabaseClient) {
          alert("Supabase client failed to initialize.");
          return;
        }

        btn.disabled = true;
        btn.querySelector(".google-btn-text").textContent = "Redirecting...";

        var rememberInput = document.getElementById("login-remember");
        var rememberMe = rememberInput ? rememberInput.checked : false;
        try {
          if (rememberMe) {
            localStorage.setItem("skinsight_remember_me", "true");
          } else {
            localStorage.removeItem("skinsight_remember_me");
          }
        } catch (e) {}

        rememberNextForOAuth();
        try {
          var response = await window.supabaseClient.auth.signInWithOAuth({
            provider: "google",
            options: {
              redirectTo: getAppUrl("index.html")
            }
          });

          if (response.error) {
            alert("Google sign-in failed: " + response.error.message);
            btn.disabled = false;
            btn.querySelector(".google-btn-text").textContent = "Continue with Google";
          }
        } catch (err) {
          alert("Google sign-in error: " + (err.message || "An unexpected error occurred."));
          btn.disabled = false;
          btn.querySelector(".google-btn-text").textContent = "Continue with Google";
        }
      });
    });
  }

  // Handle OAuth redirect & Password Recovery redirect
  async function handleOAuthRedirect() {
    if (!window.supabaseClient) return;

    var hash = window.location.hash || "";
    if (!hash || !hash.includes("access_token")) return;

    var isRecovery = hash.includes("type=recovery");
    var isResetPage = window.location.pathname.indexOf("reset-password.html") !== -1;

    if (isRecovery) {
      if (!isResetPage) {
        window.location.href = getAppUrl("reset-password.html") + hash;
      }
      return;
    }

    if (isResetPage) {
      return;
    }

    try {
      var sessionRes = await window.supabaseClient.auth.getSession();
      if (sessionRes.data && sessionRes.data.session) {
        var user = sessionRes.data.session.user;
        if (user) {
          saveCachedUser(getUserData(user));
        }
        window.history.replaceState(null, "", window.location.pathname);
        window.location.href = consumeRememberedNext();
      }
    } catch (err) {
      console.warn("OAuth redirect handling error:", err);
    }
  }

  // Check Password Reset Page validity
  async function checkPasswordResetPage() {
    var form = document.getElementById("form-update-password");
    if (!form) return;

    var expiredBlock = document.querySelector("[data-reset-expired]");
    var hash = window.location.hash || "";
    var search = window.location.search || "";

    if (hash.includes("error=") || search.includes("error=")) {
      form.style.display = "none";
      if (expiredBlock) {
        var match = (hash + "&" + search).match(/error_description=([^&]+)/);
        if (match && match[1]) {
          var p = expiredBlock.querySelector("p");
          if (p) {
            p.textContent = decodeURIComponent(match[1].replace(/\+/g, " "));
          }
        }
        expiredBlock.style.display = "block";
        expiredBlock.classList.add("show");
      }
      return;
    }

    var hasRecoveryIndicator = hash.includes("type=recovery") ||
      hash.includes("access_token") ||
      search.includes("code=");

    if (!hasRecoveryIndicator) {
      if (window.supabaseClient) {
        try {
          var res = await window.supabaseClient.auth.getSession();
          if (!res.data || !res.data.session) {
            form.style.display = "none";
            if (expiredBlock) {
              expiredBlock.style.display = "block";
              expiredBlock.classList.add("show");
            }
          }
        } catch (e) {
          form.style.display = "none";
          if (expiredBlock) {
            expiredBlock.style.display = "block";
            expiredBlock.classList.add("show");
          }
        }
      } else {
        form.style.display = "none";
        if (expiredBlock) {
          expiredBlock.style.display = "block";
          expiredBlock.classList.add("show");
        }
      }
    }
  }

  function getUserData(user) {
    if (!user) return null;
    var meta = user.user_metadata || {};
    var displayName = meta.display_name || meta.full_name || meta.name || (user.email ? user.email.split("@")[0] : "User");
    var initial = (displayName.charAt(0) || "U").toUpperCase();
    var avatarUrl = meta.avatar_url || meta.picture || "";
    return {
      id: user.id,
      email: user.email || "",
      displayName: displayName,
      initial: initial,
      avatarUrl: avatarUrl
    };
  }

  function saveCachedUser(userData) {
    try {
      var remember = localStorage.getItem("skinsight_remember_me") === "true";
      var storage = remember ? localStorage : sessionStorage;
      if (userData) {
        storage.setItem("skinsight_user", JSON.stringify(userData));
        if (!remember) {
          localStorage.removeItem("skinsight_user");
        }
        document.documentElement.classList.add("auth-user-signed-in");
      } else {
        localStorage.removeItem("skinsight_user");
        localStorage.removeItem("skinsight_logged_in");
        localStorage.removeItem("skinsight_remember_me");
        sessionStorage.removeItem("skinsight_user");
        sessionStorage.removeItem("skinsight_logged_in");
        document.documentElement.classList.remove("auth-user-signed-in");
      }
    } catch (e) { }
  }

  function getCachedUser() {
    try {
      var remember = localStorage.getItem("skinsight_remember_me") === "true";
      var storage = remember ? localStorage : sessionStorage;
      var raw = storage.getItem("skinsight_user") || sessionStorage.getItem("skinsight_user");
      if (raw) return JSON.parse(raw);

      var source = remember ? localStorage : sessionStorage;
      for (var i = 0; i < source.length; i++) {
        var k = source.key(i);
        if (k && k.indexOf("sb-") === 0 && k.indexOf("-auth-token") !== -1) {
          var sbRaw = source.getItem(k);
          if (sbRaw) {
            var sbData = JSON.parse(sbRaw);
            var u = sbData.user || (sbData.currentSession && sbData.currentSession.user);
            if (u) {
              var extracted = getUserData(u);
              saveCachedUser(extracted);
              return extracted;
            }
          }
        }
      }
    } catch (e) { }
    return null;
  }

    var signoutModalEl = null;

  function initSignOutModal() {
    if (signoutModalEl) return signoutModalEl;

    var modal = document.createElement("div");
    modal.className = "login-gate";
    modal.id = "signout-confirm-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "signout-modal-title");
    modal.innerHTML =
      '<div class="login-gate-panel signout-panel">' +
      '<div class="signout-icon-wrap">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>' +
      '<polyline points="16 17 21 12 16 7"/>' +
      '<line x1="21" y1="12" x2="9" y2="12"/>' +
      '</svg>' +
      '</div>' +
      '<h3 id="signout-modal-title">Sign Out</h3>' +
      '<p>Are you sure you want to sign out of your account?</p>' +
      '<div class="signout-btn-group">' +
      '<button type="button" class="btn btn-primary btn-danger btn-block" id="btn-confirm-signout">Yes, Sign Out</button>' +
      '<button type="button" class="btn btn-ghost btn-block" id="btn-cancel-signout">Cancel</button>' +
      '</div>' +
      '</div>';

    document.body.appendChild(modal);

    var confirmBtn = modal.querySelector("#btn-confirm-signout");
    var cancelBtn = modal.querySelector("#btn-cancel-signout");

    if (confirmBtn) {
      confirmBtn.addEventListener("click", function () {
        confirmBtn.disabled = true;
        confirmBtn.innerText = "Signing out...";
        performSignOut();
      });
    }

    if (cancelBtn) {
      cancelBtn.addEventListener("click", closeSignOutModal);
    }

    modal.addEventListener("click", function (e) {
      if (e.target === modal) {
        closeSignOutModal();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal.classList.contains("show")) {
        closeSignOutModal();
      }
    });

    signoutModalEl = modal;
    return modal;
  }

  function openSignOutModal() {
    var dropdown = document.getElementById("nav-user-dropdown");
    if (dropdown) dropdown.classList.remove("open");
    var trigger = document.getElementById("nav-user-trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "false");

    var navToggle = document.getElementById("nav-toggle");
    if (navToggle && navToggle.checked) {
      navToggle.checked = false;
    }

    var modal = initSignOutModal();
    modal.classList.add("show");
  }

  function closeSignOutModal() {
    if (signoutModalEl) {
      signoutModalEl.classList.remove("show");
    }
  }

  function handleSignOut(e) {
    if (e) e.preventDefault();
    openSignOutModal();
  }

  async function performSignOut() {
    try {
      sessionStorage.clear();
    } catch (e) { }

    saveCachedUser(null);
    renderAuthNavbar(null);

    if (window.supabaseClient) {
      try {
        await window.supabaseClient.auth.signOut();
      } catch (err) { }
    }

    try {
      localStorage.removeItem("skinsight_remember_me");
      localStorage.removeItem("skinsight_user");
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf("sb-") === 0) localStorage.removeItem(k);
      }
    } catch (e) {}

    // Replace current history entry to prevent forward-navigation back into authenticated actions
    window.location.replace("index.html");
  }

  // Account destinations shown to signed-in users, shared by the desktop dropdown and the mobile drawer.
  var ACCOUNT_LINKS = [
    { href: "ai-chat.html", icon: "message", label: "Saved consultations" },
    { href: "medication-tracker.html", icon: "pill", label: "My medications" },
    { href: "privacy.html", icon: "shield-check", label: "Privacy &amp; data" }
  ];

  function accountLinksHtml(linkClass) {
    return ACCOUNT_LINKS.map(function (l) {
      return '<li><a class="' + linkClass + '" href="' + l.href + '">' +
        '<svg class="i" aria-hidden="true" focusable="false"><use href="#i-' + l.icon + '"/></svg>' +
        '<span>' + l.label + '</span></a></li>';
    }).join("");
  }

  function renderAuthNavbar(userData) {
    var navActions = document.querySelector(".nav-auth-actions");
    var navLinks = document.querySelector(".nav-links");
    var mobileLoginItem = document.querySelector(".nav-login-item");

    if (!userData) {
      if (navActions) {
        navActions.innerHTML =
          '<a href="login.html" class="btn btn-ghost btn-sm">Log In</a>' +
          '<a href="ai-assistant-intro.html" class="btn btn-primary btn-sm">Get Started</a>';
      }
      if (navLinks) {
        var mobileProfile = navLinks.querySelector(".nav-mobile-profile");
        if (mobileProfile) mobileProfile.remove();
        var mobileSaved = navLinks.querySelector(".nav-mobile-saved");
        if (mobileSaved) mobileSaved.remove();
      }
      if (mobileLoginItem) {
        mobileLoginItem.className = "nav-login-item";
        mobileLoginItem.innerHTML = '<a href="login.html">Log In</a>';
      }
      return;
    }

    var displayName = userData.displayName || "User";
    var initial = userData.initial || (displayName.charAt(0) || "U").toUpperCase();
    var avatarUrl = userData.avatarUrl || "";
    var email = userData.email || "";

    if (navActions) {
      var avatarHtml = avatarUrl
        ? '<img src="' + escapeHtml(avatarUrl) + '" alt="' + escapeHtml(displayName) + '" class="nav-user-avatar nav-user-avatar-img" referrerpolicy="no-referrer" onerror="this.style.display=\'none\'; if(this.nextElementSibling) this.nextElementSibling.style.display=\'inline-flex\';">' +
        '<span class="nav-user-avatar" style="display:none;">' + escapeHtml(initial) + '</span>'
        : '<span class="nav-user-avatar">' + escapeHtml(initial) + '</span>';

      navActions.innerHTML =
        '<a href="ai-assistant-intro.html" class="btn btn-primary btn-sm">Get Started</a>' +
        '<div class="nav-user-menu">' +
        '<button type="button" class="nav-user-trigger" id="nav-user-trigger" aria-expanded="false" aria-controls="nav-user-dropdown" title="Account menu">' +
        avatarHtml +
        '<span class="nav-user-name">' + escapeHtml(displayName) + '</span>' +
        '<svg class="nav-user-chevron" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>' +
        '</button>' +
        // Account panel: a disclosure (button + panel of ordinary links), not an ARIA menu, so Tab/Enter work as
        // expected without arrow-key handling. Links only point to existing pages; Sign out is set apart below.
        '<div class="nav-user-dropdown" id="nav-user-dropdown">' +
        '<div class="nav-dropdown-header">' +
        '<span class="nav-dropdown-name">' + escapeHtml(displayName) + '</span>' +
        '<span class="nav-dropdown-email">' + escapeHtml(email) + '</span>' +
        '</div>' +
        '<div class="nav-dropdown-divider"></div>' +
        '<ul class="nav-dropdown-links" aria-label="Your account">' +
        accountLinksHtml("nav-dropdown-item") +
        '</ul>' +
        '<div class="nav-dropdown-divider"></div>' +
        '<button type="button" class="nav-dropdown-item nav-dropdown-logout" id="btn-supabase-logout">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>' +
        '<span>Sign Out</span>' +
        '</button>' +
        '</div>' +
        '</div>';

      var trigger = document.getElementById("nav-user-trigger");
      var dropdown = document.getElementById("nav-user-dropdown");

      if (trigger && dropdown) {
        trigger.addEventListener("click", function (e) {
          e.stopPropagation();
          var isOpen = dropdown.classList.contains("open");
          dropdown.classList.toggle("open", !isOpen);
          trigger.setAttribute("aria-expanded", String(!isOpen));
        });

        document.addEventListener("click", function (e) {
          if (!dropdown.contains(e.target) && !trigger.contains(e.target)) {
            dropdown.classList.remove("open");
            trigger.setAttribute("aria-expanded", "false");
          }
        });

        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && dropdown.classList.contains("open")) {
            var wasInside = dropdown.contains(document.activeElement);
            dropdown.classList.remove("open");
            trigger.setAttribute("aria-expanded", "false");
            if (wasInside || document.activeElement === trigger) trigger.focus();
          }
        });

        // Tabbing out of the open panel closes it.
        dropdown.addEventListener("focusout", function (e) {
          if (e.relatedTarget && !dropdown.contains(e.relatedTarget) && e.relatedTarget !== trigger) {
            dropdown.classList.remove("open");
            trigger.setAttribute("aria-expanded", "false");
          }
        });
      }

      var logoutBtn = document.getElementById("btn-supabase-logout");
      if (logoutBtn) {
        logoutBtn.addEventListener("click", handleSignOut);
      }
    }

    if (navLinks) {
      var existingProfile = navLinks.querySelector(".nav-mobile-profile");
      if (existingProfile) {
        existingProfile.remove();
      }

      var profileLi = document.createElement("li");
      profileLi.className = "nav-mobile-profile";

      var mobileAvatarHtml = avatarUrl
        ? '<img src="' + escapeHtml(avatarUrl) + '" alt="' + escapeHtml(displayName) + '" class="nav-mobile-user-avatar nav-mobile-user-avatar-img" referrerpolicy="no-referrer" onerror="this.style.display=\'none\'; if(this.nextElementSibling) this.nextElementSibling.style.display=\'inline-flex\';">' +
        '<span class="nav-mobile-user-avatar" style="display:none;">' + escapeHtml(initial) + '</span>'
        : '<span class="nav-mobile-user-avatar">' + escapeHtml(initial) + '</span>';

      profileLi.innerHTML =
        '<div class="nav-mobile-user-card">' +
        mobileAvatarHtml +
        '<div class="nav-mobile-user-details">' +
        '<span class="nav-mobile-user-name">' + escapeHtml(displayName) + '</span>' +
        '<span class="nav-mobile-user-email">' + escapeHtml(email) + '</span>' +
        '</div>' +
        '</div>';

      navLinks.insertBefore(profileLi, navLinks.firstChild);

      // Signed-in account links in the mobile menu: the same three destinations as the desktop dropdown.
      var existingSaved = navLinks.querySelector(".nav-mobile-saved");
      if (existingSaved) existingSaved.remove();
      var savedLi = document.createElement("li");
      savedLi.className = "nav-mobile-saved";
      savedLi.innerHTML = '<ul class="nav-mobile-account-links" aria-label="Your account">' +
        accountLinksHtml("nav-mobile-account-link") + '</ul>';
      navLinks.insertBefore(savedLi, profileLi.nextSibling);
    }

    if (mobileLoginItem) {
      mobileLoginItem.className = "nav-login-item nav-mobile-bottom-item";
      mobileLoginItem.innerHTML =
        '<button type="button" class="nav-mobile-signout-btn" id="mobile-supabase-logout">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>' +
        '<span>Sign Out</span>' +
        '</button>';

      var mobileLogoutBtn = document.getElementById("mobile-supabase-logout");
      if (mobileLogoutBtn) {
        mobileLogoutBtn.addEventListener("click", handleSignOut);
      }
    }
  }

  function initAuthNavbar() {
    var isResetPage = window.location.pathname.indexOf("reset-password.html") !== -1;
    if (isResetPage) {
      return;
    }

    var cached = getCachedUser();
    if (cached) {
      document.documentElement.classList.add("auth-user-signed-in");
      renderAuthNavbar(cached);
    } else {
      document.documentElement.classList.remove("auth-user-signed-in");
    }

    if (!window.supabaseClient || (typeof isSupabaseConfigured === "function" && !isSupabaseConfigured())) {
      return;
    }

    window.supabaseClient.auth.getSession().then(function (sessionRes) {
      var session = sessionRes.data ? sessionRes.data.session : null;
      var user = session ? session.user : null;

      if (user) {
        var userData = getUserData(user);
        saveCachedUser(userData);
        renderAuthNavbar(userData);
      } else {
        saveCachedUser(null);
        renderAuthNavbar(null);
      }
    }).catch(function (err) {
      console.warn("Could not check auth session:", err);
    });

    if (!window._supabaseAuthListenerAttached) {
      window._supabaseAuthListenerAttached = true;
      window.supabaseClient.auth.onAuthStateChange(function (event, session) {
        if (event === "PASSWORD_RECOVERY") return;
        var user = session ? session.user : null;
        if (user) {
          var userData = getUserData(user);
          saveCachedUser(userData);
          renderAuthNavbar(userData);
        } else {
          saveCachedUser(null);
          renderAuthNavbar(null);
          if (event === "SIGNED_OUT") {
            try {
              sessionStorage.clear();
            } catch (e) { }
          }
        }
      });
    }
  }

  // Handle Back-Forward Cache (bfcache) restore
  window.addEventListener("pageshow", function (event) {
    var cached = getCachedUser();
    // If the page was restored from bfcache after the user signed out,
    // force a clean reload to purge any stale authenticated DOM state!
    if (!cached && document.documentElement.classList.contains("auth-user-signed-in")) {
      document.documentElement.classList.remove("auth-user-signed-in");
      try {
        sessionStorage.clear();
      } catch (e) { }
      window.location.reload();
      return;
    }
    initAuthNavbar();
  });

  // Cross-tab logout & auth sync
  window.addEventListener("storage", function (e) {
    if (e.key === "skinsight_user" || (e.key && e.key.indexOf("sb-") === 0)) {
      var cached = getCachedUser();
      renderAuthNavbar(cached);
      if (!cached) {
        document.documentElement.classList.remove("auth-user-signed-in");
        try {
          sessionStorage.clear();
        } catch (err) { }
      } else {
        document.documentElement.classList.add("auth-user-signed-in");
      }
    }
  });
})();
