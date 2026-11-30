/**
 * Offers and prize odds copied from the live Tube Roadmap site (30 November 2026).
 * SumUp links have fixed prices, so a code is confirmed by email, not at card checkout.
 */
window.TUBE_ROADMAP_OFFERS = {
  timezone: "Europe/London",
  howCodesWork:
    "SumUp payment links have fixed prices, so a code is not taken off at the card checkout. Enter your code on the Contact / order form, and we will confirm the discounted price and send a matching payment link by email.",
  blackFriday: {
    enabled: true,
    start: "2026-11-27T00:00:00+00:00",
    end: "2026-11-30T23:59:59+00:00",
    discountPercent: 20,
    discountTbd: false,
    code: "BF20",
    codeTbd: false,
    label: "Black Friday",
    previewQuery: "bf"
  },
  welcome: {
    enabled: true,
    code: "WELCOME10",
    discountPercent: 10,
    appliesTo: "the first order"
  },
  nextOrder: {
    enabled: true,
    code: "NEXT10",
    discountPercent: 10,
    validDays: 60
  },
  newsletter: {
    submitEnabled: false,
    doubleOptIn: true
  },
  gift: {
    submitEnabled: false,
    minAge: 18,
    onePerEmailPerCalendarMonth: true,
    prizeExpiryDays: 30,
    confirmWithinHours: 48,
    oddsTbd: false,
    itchKeysReady: false,
    prizes: [
      { id: "free-quick-check", label: "Free Channel Quick Check", short: "Free Quick Check", oddsPercent: 3, kind: "grand", value: "£1.99" },
      { id: "free-title-fix", label: "Free Title Fix (3 improved titles + 1 thumbnail idea)", short: "Title Fix", oddsPercent: 10, kind: "win", value: "3 titles + 1 thumbnail idea" },
      { id: "off-20", label: "20% off any pack", short: "20% off", oddsPercent: 12, kind: "win", value: "20% off" },
      { id: "free-addon", label: "Free £8 add-on", short: "Free £8 add-on", oddsPercent: 10, kind: "win", value: "£8" },
      { id: "free-hts-asset-pack", label: "Free Happy Toons asset pack (itch.io key)", short: "Free asset pack", oddsPercent: 5, kind: "win", value: "itch.io download key", requiresItchKeys: true },
      { id: "off-10", label: "10% off", short: "10% off", oddsPercent: 30, kind: "win", value: "10% off" },
      { id: "checklist-5", label: "Creator Upload Checklist PDF + 5% code", short: "Checklist + 5%", oddsPercent: 30, kind: "win", value: "PDF + 5% off", code: "CHECK5" }
    ]
  }
};
