(function () {
  "use strict";

  function contactEmail() {
    var site = window.TUBE_ROADMAP_SITE || {};
    return site.contactEmail || "";
  }

  function applyContactEmail() {
    var email = contactEmail();
    if (!email) return;
    document.querySelectorAll("[data-contact-email]").forEach(function (el) {
      if (el.tagName === "A") {
        el.setAttribute("href", "mailto:" + email);
        if (!el.hasAttribute("data-contact-keep-label")) el.textContent = email;
      } else {
        el.textContent = email;
      }
    });
  }
  applyContactEmail();

  function status(el, message, isError) {
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-on");
    el.classList.toggle("is-error", !!isError);
  }

  var cookie = document.querySelector("[data-cookie]");
  var cookieBtn = document.querySelector("[data-cookie-dismiss]");
  try {
    if (cookie && localStorage.getItem("tr-cookie-note") === "1") cookie.hidden = true;
  } catch (e) {}
  if (cookie && cookieBtn) {
    cookieBtn.addEventListener("click", function () {
      cookie.hidden = true;
      try { localStorage.setItem("tr-cookie-note", "1"); } catch (e) {}
    });
  }

  document.querySelectorAll("[data-form]").forEach(function (form) {
    form.addEventListener("submit", function (event) {
      var kind = form.getAttribute("data-form");
      if (kind === "gift") return;
      event.preventDefault();
      var box = form.querySelector("[data-form-status]");
      if (kind === "contact" || kind === "order") {
        status(box, "This form does not send messages yet. Email " + (contactEmail() || "us") + ". Please do not include a home address, phone number, or date of birth.", false);
        return;
      }
      if (kind === "login" || kind === "register") {
        status(box, "Accounts are not connected yet. Sign-in will use a magic link when accounts go live. No email has been sent.", false);
        return;
      }
      if (kind === "newsletter") {
        var consent = form.querySelector('input[name="consent"]');
        var email = form.querySelector('input[name="email"], input[type="email"]');
        var addr = email && email.value ? email.value.trim() : "";
        if (!addr || addr.indexOf("@") === -1) {
          status(box, "Please enter a valid email address.", true);
          return;
        }
        if (!consent || !consent.checked) {
          status(box, "Please tick the consent box if you want to subscribe. It is left unticked by default.", true);
          return;
        }
        status(box, "Newsletter signup is not connected yet. No email has been sent, and you have not been subscribed. When this is live, we will send a confirmation email that you must click to subscribe (double opt-in).", false);
        return;
      }
      if (kind === "review") {
        status(box, "Reviews cannot be published yet. This form is a design preview. When accounts go live, only logged-in customers with a completed paid order will be able to post.", false);
      }
    });
  });

  var file = document.querySelector("[data-photo-input]");
  if (file) {
    file.addEventListener("change", function () {
      var f = file.files && file.files[0];
      var box = document.querySelector("[data-photo-status]");
      if (!f || !box) return;
      var types = ["image/jpeg", "image/png", "image/webp"];
      if (types.indexOf(f.type) === -1) {
        status(box, "Please choose a JPEG, PNG, or WebP image.", true);
        file.value = "";
        return;
      }
      if (f.size > 2 * 1024 * 1024) {
        status(box, "Please choose an image under 2 MB.", true);
        file.value = "";
        return;
      }
      status(box, "Photo selected. It will not be uploaded until reviews are connected.", false);
    });
  }

  var paymentSlugs = {
    quickCheck: "quick-check",
    starter: "starter",
    standard: "standard",
    premium: "premium",
    addon: "addon"
  };

  function isLivePaymentUrl(url) {
    if (typeof url !== "string") return false;
    var trimmed = url.trim();
    if (!trimmed || trimmed.charAt(0) === "#") return false;
    if (trimmed.indexOf("PLACEHOLDER") !== -1) return false;
    return /^https:\/\//i.test(trimmed);
  }

  function paymentUrl(key) {
    var pay = window.TUBE_ROADMAP_PAYMENTS || { enabled: false, links: {} };
    if (!pay.enabled) return null;
    var url = pay.links && pay.links[key];
    return isLivePaymentUrl(url) ? url : null;
  }

  document.querySelectorAll("[data-payment]").forEach(function (el) {
    var key = el.getAttribute("data-payment");
    var slug = paymentSlugs[key] || key;
    var fallback = "contact.html?package=" + encodeURIComponent(slug);
    var url = paymentUrl(key);
    if (url) {
      el.setAttribute("href", url);
      el.setAttribute("rel", "noopener");
      el.setAttribute("target", "_blank");
      if (el.getAttribute("data-pay-label-live")) el.textContent = el.getAttribute("data-pay-label-live");
    } else {
      el.setAttribute("href", fallback);
      el.removeAttribute("target");
      el.removeAttribute("rel");
    }
  });

  document.querySelectorAll("[data-payment-pending]").forEach(function (note) {
    note.hidden = !!paymentUrl(note.getAttribute("data-payment-pending"));
  });

  (function initOffers() {
    var offers = window.TUBE_ROADMAP_OFFERS || {};
    var how = offers.howCodesWork || "";
    document.querySelectorAll("[data-offer-how]").forEach(function (el) {
      if (!el.textContent.trim() && how) el.textContent = how;
    });

    var welcome = offers.welcome || {};
    document.querySelectorAll("[data-welcome-note]").forEach(function (el) {
      if (welcome.enabled && welcome.code) {
        el.innerHTML = "New here? Use the code <strong>" + welcome.code + "</strong> for " +
          welcome.discountPercent + "% off " + (welcome.appliesTo || "the first order") +
          ". Enter it on the <a href=\"contact.html?code=" + encodeURIComponent(welcome.code) +
          "\">Contact / order</a> form — we confirm the discounted price by email.";
      }
    });

    var next = offers.nextOrder || {};
    document.querySelectorAll("[data-next-code]").forEach(function (el) {
      if (next.code) el.textContent = next.code;
    });
    document.querySelectorAll("[data-next-percent]").forEach(function (el) {
      if (next.discountPercent) el.textContent = String(next.discountPercent);
    });
    document.querySelectorAll("[data-next-days]").forEach(function (el) {
      if (next.validDays) el.textContent = String(next.validDays);
    });

    var bf = offers.blackFriday || {};
    var banner = document.querySelector("[data-offer-banner]");
    if (!banner || !bf.enabled) return;
    var params = new URLSearchParams(window.location.search);
    var preview = params.get("preview") === (bf.previewQuery || "bf");
    var start = Date.parse(bf.start);
    var end = Date.parse(bf.end);
    var now = Date.now();
    var active = !isNaN(start) && !isNaN(end) && now >= start && now <= end;
    if (!active && !preview) {
      banner.hidden = true;
      return;
    }
    banner.hidden = false;
    var title = banner.querySelector("[data-offer-title]");
    if (title) title.textContent = bf.label || "Black Friday";
    var copy = banner.querySelector("[data-offer-copy]");
    if (copy) {
      var code = bf.code ? " Code " + bf.code + "." : "";
      var tbdBit = bf.discountTbd ? " The discount level is a draft (planned " + bf.discountPercent + "%)." : " " + bf.discountPercent + "% off.";
      copy.textContent = tbdBit + code + " Enter the code on the order form; we confirm the price by email. Offer ends 23:59 Europe/London on Monday 30 November 2026.";
    }
    var countEl = banner.querySelector("[data-offer-countdown]");
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    function tick() {
      if (!countEl) return;
      var remain = end - Date.now();
      if (remain <= 0) {
        countEl.textContent = "This offer has ended.";
        return;
      }
      var s = Math.floor(remain / 1000);
      var d = Math.floor(s / 86400);
      var h = Math.floor((s % 86400) / 3600);
      var m = Math.floor((s % 3600) / 60);
      var sec = s % 60;
      var parts = [];
      if (d > 0) parts.push(d + (d === 1 ? " day" : " days"));
      parts.push(pad(h) + ":" + pad(m) + ":" + pad(sec) + " left");
      countEl.textContent = parts.join(" · ");
    }
    tick();
    setInterval(tick, 1000);
  })();

  (function prefillOrder() {
    var select = document.getElementById("package");
    if (!select) return;
    var params = new URLSearchParams(window.location.search);
    var pack = params.get("package");
    if (pack && select.querySelector('option[value="' + pack + '"]')) select.value = pack;
    var code = params.get("code");
    var codeInput = document.getElementById("code");
    if (code && codeInput && !codeInput.value) codeInput.value = code;
  })();
})();
