/**
 * Top-navbar smooth section router (Homepage -> About -> Dashboard -> API & Data -> Methodology),
 * IntersectionObserver scroll-reveal engine, indicator carousel, stacked Methodology deck,
 * and live FastAPI response inspector.
 */

const siteNav = document.getElementById("site-nav");
const hamburgerBtn = document.getElementById("nav-hamburger");
const mobileDrawer = document.getElementById("mobile-nav-drawer");
const homeAboutSection = document.getElementById("home-about");
const homeDashboardSection = document.getElementById("home-dashboard");
const dashSidebarToggle = document.getElementById("dash-sidebar-toggle");
const homeApiSection = document.getElementById("home-api");
const homeMethodologySection = document.getElementById("home-methodology");

const apiPreviewUrl = document.getElementById("api-preview-url");
const apiPreviewPath = document.getElementById("api-preview-path");
const apiPreviewQuery = document.getElementById("api-preview-query");
const apiPreviewStatus = document.getElementById("api-preview-status");
const apiPreviewOutput = document.getElementById("api-preview-output");

const homeViewEl = document.getElementById("view-home");

let activeSubview = "map";
let revealObserver = null;

// ---------------------------------------------------------------------------
// Scroll-Reveal Animation Engine
// ---------------------------------------------------------------------------

function setupScrollReveal(rootEl) {
  if (!rootEl) return;
  if (revealObserver) {
    revealObserver.disconnect();
  }

  const targets = [
    ...rootEl.querySelectorAll("[data-reveal]"),
    ...document.querySelectorAll(".site-footer[data-reveal]"),
  ];

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    targets.forEach((el) => el.classList.add("is-revealed"));
    return;
  }

  targets.forEach((el) => {
    const delay = Number(el.getAttribute("data-reveal-delay") || 0);
    el.style.transitionDelay = delay ? `${delay}ms` : "";
    el.classList.remove("is-revealed");
  });

  revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          revealObserver.unobserve(entry.target);
        }
      }
    },
    {
      threshold: 0.08,
      rootMargin: "0px 0px -30px 0px",
    }
  );

  requestAnimationFrame(() => {
    targets.forEach((el) => revealObserver.observe(el));
  });
}

// ---------------------------------------------------------------------------
// Navbar Scroll State, Scroll-Spy & Mobile Menu
// ---------------------------------------------------------------------------

let lastScrolled = null;
let lastHighlightKey = null;
let scrollTicking = false;
const navLinkBtns = [...document.querySelectorAll(".nav-link, .mobile-nav-link")];

function setActiveNavHighlight(navKey) {
  if (navKey === lastHighlightKey) return;
  lastHighlightKey = navKey;
  navLinkBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === navKey);
  });
}

function updateNavScroll() {
  scrollTicking = false;
  if (!siteNav) return;

  const isScrolled = window.scrollY > 24;
  if (isScrolled !== lastScrolled) {
    lastScrolled = isScrolled;
    siteNav.classList.toggle("is-scrolled", isScrolled);
  }

  let highlightKey = "home";
  if (homeMethodologySection && homeMethodologySection.getBoundingClientRect().top <= 180) {
    highlightKey = "methodology";
  } else if (homeApiSection && homeApiSection.getBoundingClientRect().top <= 180) {
    highlightKey = "api";
  } else if (homeDashboardSection && homeDashboardSection.getBoundingClientRect().top <= 180) {
    highlightKey = "dashboard";
  } else if (homeAboutSection && homeAboutSection.getBoundingClientRect().top <= 180) {
    highlightKey = "about";
  }
  setActiveNavHighlight(highlightKey);
}

function onScroll() {
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(updateNavScroll);
  }
}

function closeMobileMenu() {
  if (!mobileDrawer || !hamburgerBtn) return;
  mobileDrawer.classList.remove("open");
  mobileDrawer.setAttribute("aria-hidden", "true");
  hamburgerBtn.setAttribute("aria-expanded", "false");
}

if (hamburgerBtn && mobileDrawer) {
  hamburgerBtn.addEventListener("click", () => {
    const isOpen = mobileDrawer.classList.toggle("open");
    mobileDrawer.setAttribute("aria-hidden", String(!isOpen));
    hamburgerBtn.setAttribute("aria-expanded", String(isOpen));
  });

  document.addEventListener("click", (e) => {
    if (!mobileDrawer.classList.contains("open")) return;
    if (!mobileDrawer.contains(e.target) && !hamburgerBtn.contains(e.target)) {
      closeMobileMenu();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mobileDrawer.classList.contains("open")) {
      closeMobileMenu();
    }
  });
}

window.addEventListener("scroll", onScroll, { passive: true });

// ---------------------------------------------------------------------------
// Dashboard 01 / 02 / 03 Sub-Views
// ---------------------------------------------------------------------------

async function setDashboardSubview(subview = "map") {
  activeSubview = subview;

  document.querySelectorAll(".subview-tab").forEach((tab) => {
    const isMatch = tab.dataset.subview === subview;
    tab.classList.toggle("active", isMatch);
    tab.setAttribute("aria-selected", String(isMatch));
  });

  const app = window.nusantaraApp;
  if (!app) return;

  if (subview === "profiles") {
    app.showOverview("profiles");
  } else if (subview === "compare") {
    await app.showCompareView();
  } else {
    app.showInteractiveMap();
  }
}

// ---------------------------------------------------------------------------
// Smooth Section Navigation (Homepage, About, Dashboard, API & Data, Methodology)
// ---------------------------------------------------------------------------

async function navigateToPage(pageKey, { subview = null } = {}) {
  closeMobileMenu();

  if (pageKey === "about" && homeAboutSection) {
    setActiveNavHighlight("about");
    homeAboutSection.scrollIntoView({ behavior: "smooth" });
    return;
  }

  if (pageKey === "dashboard" && homeDashboardSection) {
    setActiveNavHighlight("dashboard");
    await setDashboardSubview(subview || activeSubview || "map");
    if (window.nusantaraApp) {
      window.nusantaraApp.invalidateMap();
    }
    homeDashboardSection.scrollIntoView({ behavior: "smooth" });
    return;
  }

  if (pageKey === "api" && homeApiSection) {
    setActiveNavHighlight("api");
    homeApiSection.scrollIntoView({ behavior: "smooth" });
    return;
  }

  if (pageKey === "methodology" && homeMethodologySection) {
    setActiveNavHighlight("methodology");
    homeMethodologySection.scrollIntoView({ behavior: "smooth" });
    return;
  }

  // Homepage top
  setActiveNavHighlight("home");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ---------------------------------------------------------------------------
// Stacked Click-to-Expand Methodology Deck
// ---------------------------------------------------------------------------

const methodCards = [...document.querySelectorAll("[data-method-card]")];

function activateMethodCard(targetCard) {
  methodCards.forEach((card) => {
    const active = card === targetCard;
    card.classList.toggle("is-active", active);
    card.setAttribute("aria-expanded", String(active));
  });
}

methodCards.forEach((card) => {
  card.addEventListener("click", (e) => {
    // Allow inner CTA buttons to navigate without re-triggering card toggle
    if (e.target.closest("button, a")) return;
    activateMethodCard(card);
  });

  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      if (e.target.closest("button, a")) return;
      e.preventDefault();
      activateMethodCard(card);
    }
  });
});

// ---------------------------------------------------------------------------
// Event Listeners
// ---------------------------------------------------------------------------

document.querySelectorAll("[data-page]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetPage = btn.dataset.page;
    const subview = btn.dataset.subview || null;
    navigateToPage(targetPage, { subview });
  });
});

// 01 / 02 / 03 Dashboard switcher rows
document.querySelectorAll(".subview-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    setDashboardSubview(tab.dataset.subview);
  });
});

// Dashboard sidebar collapse / expand toggle
if (dashSidebarToggle && homeDashboardSection) {
  dashSidebarToggle.addEventListener("click", () => {
    const isCollapsed = homeDashboardSection.classList.toggle("is-sidebar-collapsed");
    dashSidebarToggle.setAttribute("aria-expanded", String(!isCollapsed));
    dashSidebarToggle.setAttribute("aria-label", isCollapsed ? "Show dashboard sidebar" : "Hide dashboard sidebar");
    dashSidebarToggle.title = isCollapsed ? "Show sidebar" : "Hide sidebar";

    if (window.nusantaraApp) {
      window.nusantaraApp.invalidateMap();
      setTimeout(() => window.nusantaraApp.invalidateMap(), 320);
    }
  });
}

// Metric jump buttons (carousel + methodology cards -> scroll to Dashboard map & select metric)
document.querySelectorAll("[data-jump-metric]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const metric = btn.dataset.jumpMetric;
    await navigateToPage("dashboard", { subview: "map" });
    if (window.nusantaraApp) {
      await window.nusantaraApp.setMetric(metric);
    }
  });
});

// About Page 3 horizontal indicator carousel controls
const tracksCarousel = document.getElementById("tracks-carousel");
const tracksPrevBtn = document.getElementById("tracks-prev-btn");
const tracksNextBtn = document.getElementById("tracks-next-btn");

function syncCarouselButtons() {
  if (!tracksCarousel || !tracksPrevBtn || !tracksNextBtn) return;
  const maxScroll = tracksCarousel.scrollWidth - tracksCarousel.clientWidth;
  tracksPrevBtn.disabled = tracksCarousel.scrollLeft <= 4;
  tracksNextBtn.disabled = tracksCarousel.scrollLeft >= maxScroll - 4;
}

if (tracksCarousel && tracksPrevBtn && tracksNextBtn) {
  const getStepPx = () => Math.min(440, Math.max(260, Math.round(tracksCarousel.clientWidth * 0.85)));
  tracksPrevBtn.addEventListener("click", () => {
    tracksCarousel.scrollBy({ left: -getStepPx(), behavior: "smooth" });
  });
  tracksNextBtn.addEventListener("click", () => {
    tracksCarousel.scrollBy({ left: getStepPx(), behavior: "smooth" });
  });
  tracksCarousel.addEventListener("scroll", syncCarouselButtons, { passive: true });
  window.addEventListener("resize", syncCarouselButtons);
  syncCarouselButtons();
}

// Live API & Data endpoint inspector
function renderPreviewUrl(endpoint) {
  const qIdx = endpoint.indexOf("?");
  const basePath = qIdx >= 0 ? endpoint.slice(0, qIdx) : endpoint;
  const queryPart = qIdx >= 0 ? endpoint.slice(qIdx) : "";

  if (apiPreviewPath) {
    apiPreviewPath.textContent = basePath;
  }
  if (apiPreviewQuery) {
    apiPreviewQuery.textContent = queryPart;
  }
  if (!apiPreviewPath && apiPreviewUrl) {
    apiPreviewUrl.textContent = `GET ${endpoint}`;
  }
}

async function loadApiEndpoint(endpoint) {
  if (!endpoint || !apiPreviewOutput) return;

  renderPreviewUrl(endpoint);
  if (apiPreviewStatus) apiPreviewStatus.textContent = "Loading…";
  apiPreviewOutput.textContent = "Fetching live JSON from FastAPI…";

  try {
    const res = await fetch(endpoint, { headers: { Accept: "application/json" } });
    const data = await res.json();
    if (apiPreviewStatus) apiPreviewStatus.textContent = `${res.status} ${res.ok ? "OK" : "Error"}`;
    apiPreviewOutput.textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    if (apiPreviewStatus) apiPreviewStatus.textContent = "Network Error";
    apiPreviewOutput.textContent = `Failed to reach ${endpoint}: ${err.message}`;
  }
}

document.querySelectorAll("[data-try-endpoint]").forEach((el) => {
  el.addEventListener("click", () => {
    loadApiEndpoint(el.dataset.tryEndpoint);
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      loadApiEndpoint(el.dataset.tryEndpoint);
    }
  });
});

// ---------------------------------------------------------------------------
// Initial Boot
// ---------------------------------------------------------------------------

setupScrollReveal(homeViewEl);
updateNavScroll();
loadApiEndpoint("/api/health");
