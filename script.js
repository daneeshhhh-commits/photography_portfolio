/* ==========================================================================
   LIQUID GLASS GALLERY, HERO CROSSFADE & AMBIENT LIGHTING (script.js)
   ========================================================================== */

/* --------------------------------------------------------------------------
   EASY TIMING CONTROLS
   (Visual blur/opacity/fade-out speeds live at the top of style.css :root)
   -------------------------------------------------------------------------- */
const HERO_SLIDE_DURATION_MS = 5500; // How long each hero photo stays before crossfading
const HERO_FADE_DURATION_MS = 2000;  // Crossfade overlap duration (syncs --hero-fade-duration)

// Hero Typewriter Taglines (edit, reorder, or add new phrases anytime)
const HERO_TAGLINES = [
  "chasing lights and shadows",
  "experimenting slow shutters",
  "freezing motion",
  "finding stories",
];
const TYPEWRITER_TYPE_MS = 65;     // Typing speed per character (ms)
const TYPEWRITER_DELETE_MS = 36;   // Backspace speed per character (ms)
const TYPEWRITER_PAUSE_MS = 1800;  // Pause when a full phrase finishes typing (ms)
const TYPEWRITER_GAP_MS = 380;     // Pause before typing the next phrase (ms)

// Full-Site Hero Ambient Background Controls (also reads --hero-ambient-max-opacity in style.css)
const HERO_AMBIENT_MAX_OPACITY = 0.42;     // Peak ambient intensity near top of page (0 to 1)
const HERO_AMBIENT_FADE_DISTANCE_PX = 950; // Scroll distance (px) before fading fully to 0

// Contact Box Liquid Ripple Controls
const CONTACT_RIPPLE_DURATION_MS = 2300;   // Duration of each expanding liquid ripple (~2.0-2.5s)
const CONTACT_RIPPLE_INTENSITY = 0.34;     // Translucent glass ring intensity (0 to 1)
const CONTACT_RIPPLE_MAX = 12;             // Cap simultaneous ripples for smooth performance
const CONTACT_RIPPLE_STEP_PX = 40;         // Minimum pointer movement (px) between move waves

// Single consistent desktop gate for restoring richer pre-fix desktop-only animations
const isDesktopRich = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (min-width: 769px)"
).matches;

// Stop mid-page browser scroll restoration from colliding with masonry/font layout on refresh
if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

// Keep CSS crossfade variable synchronized with HERO_FADE_DURATION_MS
document.documentElement.style.setProperty(
  "--hero-fade-duration",
  `${HERO_FADE_DURATION_MS}ms`
);

// Enable SVG backdrop-filter refraction strictly on desktop browsers that support it cleanly
// (Small desktop droplets use url(#...); mobile & wide panels stay on frosted blur/saturate)
if (
  typeof window.chrome !== "undefined" &&
  window.matchMedia("(hover: hover) and (min-width: 769px)").matches &&
  CSS.supports("backdrop-filter", "blur(10px) url(#liquid-glass-refraction)")
) {
  document.documentElement.classList.add("supports-refraction");
}

// DOM References
const heroSection = document.getElementById("hero");
const heroAmbientBg = document.getElementById("hero-ambient-bg");
const heroWordmark = document.getElementById("hero-wordmark");
const heroTypewriter = document.getElementById("hero-typewriter");
const heroExploreBtn = document.getElementById("hero-explore-btn");
const heroSlideA = document.getElementById("hero-slide-a");
const heroSlideB = document.getElementById("hero-slide-b");
const heroAmbientA = document.getElementById("hero-ambient-a");
const heroAmbientB = document.getElementById("hero-ambient-b");
const ambientWashA = document.getElementById("ambient-wash-a");
const ambientWashB = document.getElementById("ambient-wash-b");
const contactPanel = document.getElementById("contact-panel");
const contactRippleCanvas = document.getElementById("contact-ripple-canvas");

const navbar = document.getElementById("navbar");
const navDroplet = document.getElementById("nav-droplet");
const navLinks = document.getElementById("nav-links");

const filterShell = document.querySelector(".filter-shell");
const filterButtonsWrap = document.getElementById("filter-buttons");
const glassDroplet = document.getElementById("glass-droplet");
const galleryGrid = document.getElementById("gallery-grid");
const galleryCountMask = document.getElementById("gallery-count-mask");
const galleryStatus = document.getElementById("gallery-status");

const lightbox = document.getElementById("lightbox");
const lightboxStage = document.getElementById("lightbox-stage");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCategory = document.getElementById("lightbox-category");
const lightboxCounter = document.getElementById("lightbox-counter");
const lightboxExifPill = document.getElementById("lightbox-exif-pill");
const lightboxExifText = document.getElementById("lightbox-exif-text");
const lightboxCloseBtn = document.getElementById("lightbox-close");
const lightboxPrevBtn = document.getElementById("lightbox-prev");
const lightboxNextBtn = document.getElementById("lightbox-next");

const photoList = typeof PHOTOS !== "undefined" && Array.isArray(PHOTOS) ? PHOTOS : [];
let activeCategory = "All";
let visiblePhotos = [...photoList];
let currentIndex = 0;

/* ==========================================================================
   1. SEAMLESS HERO CROSSFADE PHOTO LOOP
   Pulls photos marked hero: true in photos.js (or falls back to all photos).
   Preloads the next image and alternates two stacked <img> layers so one
   photo dissolves smoothly into the next with zero dark gaps or flickering.
   ========================================================================== */
const heroImageCache = new Map();

function preloadImage(src) {
  if (!src || heroImageCache.has(src)) return;
  const loader = new Image();
  loader.src = src;
  heroImageCache.set(src, loader);
}

function getHeroPhotoPool() {
  const isMobile = window.matchMedia("(max-width: 768px)").matches;
  const orientedPool = photoList.filter((photo) =>
    isMobile ? photo.heroMobile === true : photo.heroDesktop === true
  );
  if (orientedPool.length > 0) return orientedPool;

  const sharedHeroPool = photoList.filter((photo) => photo.hero === true);
  return sharedHeroPool.length > 0 ? sharedHeroPool : photoList;
}

let isHeroInView = true;
let onHeroVisibilityChange = null;
let cachedAmbientFadeOutMs = 850;

function initHeroSlideshow() {
  if (!heroSlideA || !heroSlideB || photoList.length === 0) return;

  let heroPhotos = getHeroPhotoPool();
  let currentHeroIndex = 0;
  let activeSlideKey = "a";

  const mobileHeroQuery = window.matchMedia("(max-width: 768px)");

  function getHeroSlideSrc(photo) {
    // Keep desktop hero slides crisp at full resolution; use lighter grid copy on phones
    if (mobileHeroQuery.matches && photo.src && photo.src.startsWith("images/")) {
      return getVariantSrc(photo.src, "grid") || getSafeSrc(photo.src, photo.category);
    }
    return getSafeSrc(photo.src, photo.category);
  }

  function getHeroAmbientSrc(photo) {
    // Desktop restores full live-blurred hero photo (already cached); mobile keeps tiny pre-baked glow asset
    if (isDesktopRich) {
      return getHeroSlideSrc(photo);
    }
    return getVariantSrc(photo.src, "glow") || getSafeSrc(photo.src, photo.category);
  }

  function updateHeroPauseState() {
    const paused = isDesktopRich ? document.hidden : !isHeroInView || document.hidden;
    heroSlideA.classList.toggle("is-paused", paused);
    heroSlideB.classList.toggle("is-paused", paused);
    onHeroVisibilityChange?.(paused);
  }

  if (heroSection && "IntersectionObserver" in window) {
    const heroObserver = new IntersectionObserver(
      (entries) => {
        isHeroInView = entries[0]?.isIntersecting ?? true;
        updateHeroPauseState();
      },
      { threshold: 0.01 }
    );
    heroObserver.observe(heroSection);
  }

  document.addEventListener("visibilitychange", updateHeroPauseState);

  // Switch hero pool automatically if crossing the mobile/desktop breakpoint
  mobileHeroQuery.addEventListener("change", () => {
    heroPhotos = getHeroPhotoPool();
    currentHeroIndex = 0;
    const firstOriented = heroPhotos[0];
    if (!firstOriented) return;
    const slideSrc = getHeroSlideSrc(firstOriented);
    const ambSrc = getHeroAmbientSrc(firstOriented);
    const activeLayer = activeSlideKey === "a" ? heroSlideA : heroSlideB;
    const activeAmb = activeSlideKey === "a" ? heroAmbientA : heroAmbientB;
    activeLayer.src = slideSrc;
    if (activeAmb) activeAmb.src = ambSrc;
    if (heroPhotos.length > 1) {
      preloadImage(getHeroSlideSrc(heroPhotos[1]));
      preloadImage(getHeroAmbientSrc(heroPhotos[1]));
    }
  });

  const first = heroPhotos[0];
  const firstSrc = getHeroSlideSrc(first);
  const firstAmbSrc = getHeroAmbientSrc(first);
  heroSlideA.src = firstSrc;
  heroSlideA.classList.add("is-active", "is-drifting");

  // Keep the full-site hero ambient backdrop synced using pre-blurred ~160px glow asset
  if (heroAmbientA) {
    heroAmbientA.src = firstAmbSrc;
    heroAmbientA.classList.add("is-active");
  }

  if (heroPhotos.length <= 1) return;

  // Preload the upcoming photo right away
  const second = heroPhotos[1];
  preloadImage(getHeroSlideSrc(second));
  preloadImage(getHeroAmbientSrc(second));

  setInterval(() => {
    // Pause slideshow when tab is hidden (and offscreen on mobile/touch)
    if (isDesktopRich ? document.hidden : !isHeroInView || document.hidden) return;

    const nextIndex = (currentHeroIndex + 1) % heroPhotos.length;
    const nextPhoto = heroPhotos[nextIndex];
    const nextSrc = getHeroSlideSrc(nextPhoto);
    const nextAmbSrc = getHeroAmbientSrc(nextPhoto);

    const incoming = activeSlideKey === "a" ? heroSlideB : heroSlideA;
    const outgoing = activeSlideKey === "a" ? heroSlideA : heroSlideB;
    const incomingAmb = activeSlideKey === "a" ? heroAmbientB : heroAmbientA;
    const outgoingAmb = activeSlideKey === "a" ? heroAmbientA : heroAmbientB;

    // Reset incoming layer scale cleanly while hidden, then start overlapping crossfade
    incoming.classList.remove("is-active", "is-drifting", "is-paused");
    incoming.src = nextSrc;
    void incoming.offsetWidth;
    incoming.classList.add("is-active", "is-drifting");

    // Mirror the exact same crossfade onto the full-site ambient backdrop
    if (incomingAmb && outgoingAmb) {
      incomingAmb.src = nextAmbSrc;
      incomingAmb.classList.add("is-active");
      outgoingAmb.classList.remove("is-active");
    }

    // Fade outgoing layer out while letting its gentle drift finish smoothly
    outgoing.classList.remove("is-active");
    setTimeout(() => {
      if (!outgoing.classList.contains("is-active")) {
        outgoing.classList.remove("is-drifting");
      }
    }, HERO_FADE_DURATION_MS + 120);

    activeSlideKey = activeSlideKey === "a" ? "b" : "a";
    currentHeroIndex = nextIndex;

    // Preload the slide after next so future transitions never stutter
    const upcoming = heroPhotos[(nextIndex + 1) % heroPhotos.length];
    preloadImage(getHeroSlideSrc(upcoming));
    preloadImage(getHeroAmbientSrc(upcoming));
  }, HERO_SLIDE_DURATION_MS);
}

/* ==========================================================================
   1B. UNIFIED PASSIVE SCROLL COORDINATOR & HERO AMBIENT SCROLL FADE
   Single rAF-throttled passive scroll listener drives:
   - Hero ambient background fade (with visibility hidden at 0 opacity)
   - Cached-position navbar scroll-spy (zero getBoundingClientRect during scroll)
   - Velocity-gated mobile scroll-focus glow
   ========================================================================== */
let onScrollHeroAmbient = null;
let onScrollNavSpy = null;
let onScrollTouchFocus = null;
let refreshHeroAmbientCache = null;
let refreshNavSectionCache = null;

function initMasterScrollLoop() {
  let scrollRafPending = false;
  let lastScrollY = window.scrollY;
  let lastFrameTime = performance.now();

  function runScrollFrame() {
    scrollRafPending = false;
    const now = performance.now();
    const scrollY = window.scrollY;
    const dt = Math.max(now - lastFrameTime, 8);
    const deltaY = scrollY - lastScrollY;
    const velocityPxPerMs = Math.abs(deltaY) / dt;

    lastScrollY = scrollY;
    lastFrameTime = now;

    if (document.documentElement.classList.contains("debug-no-scroll-js")) return;

    onScrollHeroAmbient?.(scrollY);
    onScrollNavSpy?.(scrollY, velocityPxPerMs);
    onScrollTouchFocus?.(velocityPxPerMs);
  }

  window.addEventListener(
    "scroll",
    () => {
      if (scrollRafPending) return;
      scrollRafPending = true;
      requestAnimationFrame(runScrollFrame);
    },
    { passive: true }
  );
}

function initHeroAmbientScrollFade() {
  let cachedHeroMaxOpacity = HERO_AMBIENT_MAX_OPACITY;
  let lastWrittenOpacity = -1;
  let isHeroAmbientHidden = null;

  function readHeroMaxOpacity() {
    const cssMax = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--hero-ambient-max-opacity")
    );
    cachedHeroMaxOpacity = Number.isFinite(cssMax) ? cssMax : HERO_AMBIENT_MAX_OPACITY;
  }

  function updateHeroAmbientOpacity(scrollY = window.scrollY) {
    const fadeDist = Math.max(HERO_AMBIENT_FADE_DISTANCE_PX, 1);
    const progress = Math.min(Math.max(scrollY / fadeDist, 0), 1);
    const nextOpacity = cachedHeroMaxOpacity * (1 - progress);

    if (heroAmbientBg) {
      const shouldHide = nextOpacity <= 0.002;
      if (shouldHide !== isHeroAmbientHidden || Math.abs(nextOpacity - lastWrittenOpacity) >= 0.002) {
        lastWrittenOpacity = shouldHide ? 0 : nextOpacity;
        // Write opacity directly on #hero-ambient-bg so scrolling never invalidates :root styles
        heroAmbientBg.style.opacity = shouldHide ? "0" : nextOpacity.toFixed(3);
        if (shouldHide !== isHeroAmbientHidden) {
          isHeroAmbientHidden = shouldHide;
          heroAmbientBg.style.display = shouldHide ? "none" : "block";
          heroAmbientBg.classList.toggle("is-hidden", shouldHide);
        }
      }
    }
  }

  refreshHeroAmbientCache = () => {
    readHeroMaxOpacity();
    lastWrittenOpacity = -1;
    updateHeroAmbientOpacity(window.scrollY);
  };

  onScrollHeroAmbient = updateHeroAmbientOpacity;

  readHeroMaxOpacity();
  updateHeroAmbientOpacity(window.scrollY);
}

/* ==========================================================================
   2. YOUTUBE-INSPIRED ADAPTIVE AMBIENT LIGHTING
   Mirrors the hovered photo into a blurred, saturated full-page wash behind
   the gallery and a localized aura behind the hovered card.
   ========================================================================== */
let activeWashKey = "a";

function activatePageAmbientWash(imageSrc) {
  if (!ambientWashA || !ambientWashB || !imageSrc) return;

  const incoming = activeWashKey === "a" ? ambientWashB : ambientWashA;
  const outgoing = activeWashKey === "a" ? ambientWashA : ambientWashB;

  incoming.src = imageSrc;
  incoming.classList.add("is-visible");
  outgoing.classList.remove("is-visible");

  activeWashKey = activeWashKey === "a" ? "b" : "a";
}

// Single reusable .photo-rim node moved cleanly only on desktop hover
let sharedRimImg = null;
let activeRimSlot = null;
let rimCleanupTimer = null;
const touchCoarseQuery = window.matchMedia("(hover: none), (pointer: coarse)");

function getSharedRimImg() {
  if (!sharedRimImg) {
    sharedRimImg = document.createElement("img");
    sharedRimImg.className = "photo-rim";
    sharedRimImg.alt = "";
    sharedRimImg.setAttribute("aria-hidden", "true");
    sharedRimImg.decoding = "async";
    sharedRimImg.addEventListener("error", () => {
      const fullSrc = sharedRimImg.dataset.fullSrc;
      if (fullSrc && sharedRimImg.src !== fullSrc) {
        sharedRimImg.src = fullSrc;
      }
    });
  }
  return sharedRimImg;
}

function clearAllAmbientLighting() {
  if (rimCleanupTimer) {
    clearTimeout(rimCleanupTimer);
    rimCleanupTimer = null;
  }
  galleryGrid
    .querySelectorAll(".photo-slot.is-ambient-active, .photo-slot.is-rim-leaving")
    .forEach((slot) => slot.classList.remove("is-ambient-active", "is-settled-focus", "is-rim-leaving"));
  activeRimSlot = null;

  if (ambientWashA) ambientWashA.classList.remove("is-visible");
  if (ambientWashB) ambientWashB.classList.remove("is-visible");
}

function activateCardAmbient(slot) {
  if (!slot) return;
  if (rimCleanupTimer) {
    clearTimeout(rimCleanupTimer);
    rimCleanupTimer = null;
  }

  if (activeRimSlot && activeRimSlot !== slot) {
    activeRimSlot.classList.remove("is-ambient-active", "is-settled-focus", "is-rim-leaving");
  }
  slot.classList.remove("is-rim-leaving");

  const auraImg = slot.querySelector(".photo-aura");
  const glowSrc = slot.dataset.glowSrc;
  if (auraImg && glowSrc && auraImg.dataset.loadedSrc !== glowSrc) {
    auraImg.dataset.loadedSrc = glowSrc;
    auraImg.src = glowSrc;
  }

  const card = slot.querySelector(".photo-card");
  const rimSrc = slot.dataset.rimSrc;
  const fullSrc = slot.dataset.fullSrc;
  if (card && rimSrc && !touchCoarseQuery.matches) {
    const rim = getSharedRimImg();
    rim.dataset.fullSrc = fullSrc || "";
    if (rim.dataset.src !== rimSrc) {
      rim.dataset.src = rimSrc;
      rim.src = rimSrc;
    }
    if (rim.parentNode !== card) {
      card.insertBefore(rim, card.firstChild);
    }
  }

  activeRimSlot = slot;
  slot.classList.add("is-ambient-active");
}

function deactivateCardAmbient(slot, { immediate = false } = {}) {
  if (!slot) return;
  slot.classList.remove("is-ambient-active", "is-settled-focus");

  if (slot !== activeRimSlot) {
    slot.classList.remove("is-rim-leaving");
    return;
  }

  if (rimCleanupTimer) {
    clearTimeout(rimCleanupTimer);
    rimCleanupTimer = null;
  }

  if (immediate) {
    slot.classList.remove("is-rim-leaving");
    activeRimSlot = null;
    return;
  }

  // Pure CSS opacity fade out using cached startup duration (zero getComputedStyle / DOM removal mid-scroll)
  slot.classList.add("is-rim-leaving");
  rimCleanupTimer = setTimeout(() => {
    rimCleanupTimer = null;
    if (!slot.classList.contains("is-ambient-active")) {
      slot.classList.remove("is-rim-leaving");
      if (activeRimSlot === slot) activeRimSlot = null;
    }
  }, cachedAmbientFadeOutMs + 60);
}

/* ==========================================================================
   3. SAFE IMAGE PATH & SVG FALLBACK
   ========================================================================== */
function createFallbackSvg(category = "Photo") {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
      <rect width="600" height="750" fill="#10141c"/>
      <rect x="28" y="28" width="544" height="694" rx="18" fill="none" stroke="#74c0fc" stroke-opacity="0.35" stroke-dasharray="8 8"/>
      <text x="300" y="385" fill="#74c0fc" font-family="sans-serif" font-size="14" letter-spacing="3" text-anchor="middle">${String(category).toUpperCase()}</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function getSafeSrc(src, category) {
  return src ? encodeURI(src) : createFallbackSvg(category);
}

function getVariantSrc(src, variantFolder) {
  if (!src || !src.startsWith("images/")) return "";
  const fileName = src.slice("images/".length);
  return encodeURI(`images/${variantFolder}/${fileName}`);
}

function getGridWidth(photo) {
  if (!photo || !photo.w || !photo.h) return 960;
  const longEdge = Math.max(photo.w, photo.h);
  if (longEdge <= 960) return photo.w;
  return Math.max(1, Math.round(photo.w * (960 / longEdge)));
}

/* ==========================================================================
   3. REUSABLE LIQUID GLASS SPRING & DRAG CONTROLLER (LiquidGlassPill)
   Drives BOTH the Top Navigation Bar and the Gallery Category Pill with
   identical damped-spring physics, velocity-based squash-and-stretch,
   magnetic drag, pointer-tracked light reflection, and optional haptics.
   ========================================================================== */
class LiquidGlassPill {
  constructor({
    shell,
    droplet,
    itemSelector,
    activeClass,
    useAriaPressed = false,
    onSelect,
  }) {
    this.shell = shell;
    this.droplet = droplet;
    this.itemSelector = itemSelector;
    this.activeClass = activeClass;
    this.useAriaPressed = useAriaPressed;
    this.onSelect = onSelect;

    // Shared damped-spring constants (identical feel across both bars)
    this.stiffness = 340;
    this.damping = 24;
    this.scaleStiffness = 420;
    this.scaleDamping = 24;

    // Spring state (position, size, velocity, and squash-stretch scale)
    this.state = {
      x: 0, vx: 0,
      y: 0, vy: 0,
      w: 0, vw: 0,
      h: 0, vh: 0,
      sx: 1, vsx: 0,
      sy: 1, vsy: 0,
    };
    this.target = { x: 0, y: 0, w: 0, h: 0 };

    this.activeItem = null;
    this.previewItem = null;
    this.isPressed = false;
    this.hasDragged = false;
    this.magneticOffsetX = 0;
    this.magneticOffsetY = 0;
    this.startClientX = 0;
    this.startClientY = 0;
    this.lastPointerUpTime = 0;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.shellRect = null;
    this.itemRects = new Map();
    this.itemBoxes = new Map();
    this.dropletBaseW = 0;
    this.dropletBaseH = 0;

    this.reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.bindEvents();
  }

  // Cache shell rects and item { x, y, w, h } boxes so pointermove and scroll-spy never force reflow
  refreshMetrics() {
    this.shellRect = this.shell.getBoundingClientRect();
    this.itemRects.clear();
    this.itemBoxes.clear();
    const originLeft = this.shellRect.left + this.shell.clientLeft - this.shell.scrollLeft;
    const originTop = this.shellRect.top + this.shell.clientTop - this.shell.scrollTop;
    for (const item of this.getItems()) {
      const rect = item.getBoundingClientRect();
      this.itemRects.set(item, rect);
      this.itemBoxes.set(item, {
        x: rect.left - originLeft,
        y: rect.top - originTop,
        w: rect.width,
        h: rect.height,
      });
    }
  }

  setDropletBaseSize(w, h) {
    if (w > 0 && h > 0 && (w !== this.dropletBaseW || h !== this.dropletBaseH)) {
      this.dropletBaseW = w;
      this.dropletBaseH = h;
      this.droplet.style.width = `${w}px`;
      this.droplet.style.height = `${h}px`;
    }
  }

  getItems() {
    return [...this.shell.querySelectorAll(this.itemSelector)];
  }

  isReducedMotion() {
    return this.reducedMotionQuery.matches;
  }

  // Measures a tab's exact position inside the shell's scrollable content box
  measureItem(item) {
    const shellRect = this.shell.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    return {
      x: itemRect.left - shellRect.left - this.shell.clientLeft + this.shell.scrollLeft,
      y: itemRect.top - shellRect.top - this.shell.clientTop + this.shell.scrollTop,
      w: itemRect.width,
      h: itemRect.height,
    };
  }

  isScrollable() {
    return this.shell.scrollWidth > this.shell.clientWidth + 2;
  }

  scrollItemIntoView(item, instant = false) {
    if (!this.isScrollable() || !item) return;
    const box = this.itemBoxes.get(item) || this.measureItem(item);
    const targetScrollLeft = Math.max(0, box.x - (this.shell.clientWidth - box.w) / 2);
    this.shell.scrollTo({
      left: targetScrollLeft,
      behavior: instant || this.isReducedMotion() ? "auto" : "smooth",
    });
  }

  // Finds the tab directly under (clientX, clientY) or closest horizontally (uses cached rects when available)
  findItemAtPoint(clientX, clientY, useCache = false) {
    const items = this.getItems();
    if (items.length === 0) return null;

    let closest = items[0];
    let bestScore = Infinity;

    for (const item of items) {
      const rect = (useCache && this.itemRects.get(item)) || item.getBoundingClientRect();
      const inside =
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom;

      if (inside) return item;

      const dx = Math.max(rect.left - clientX, 0, clientX - rect.right);
      const dy = Math.max(rect.top - clientY, 0, clientY - rect.bottom);
      const dist = dx + dy * 2.2;
      if (dist < bestScore) {
        bestScore = dist;
        closest = item;
      }
    }

    return closest;
  }

  // Updates --pointer-x / --pointer-y using cached shellRect + spring state (zero layout reads during pointermove)
  updateLightReflection(clientX, clientY) {
    if (!this.shellRect) {
      this.shellRect = this.shell.getBoundingClientRect();
    }
    const w = this.state.w;
    const h = this.state.h;
    if (w <= 0 || h <= 0) return;

    const dropletLeft = this.shellRect.left + this.shell.clientLeft - this.shell.scrollLeft + this.state.x;
    const dropletTop = this.shellRect.top + this.shell.clientTop - this.shell.scrollTop + this.state.y;
    const px = ((clientX - dropletLeft) / w) * 100;
    const py = ((clientY - dropletTop) / h) * 100;
    this.droplet.style.setProperty("--pointer-x", `${Math.max(-25, Math.min(125, px))}%`);
    this.droplet.style.setProperty("--pointer-y", `${Math.max(-25, Math.min(125, py))}%`);
  }

  triggerHaptic() {
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(8);
    }
  }

  setItemClasses(selectedItem) {
    this.getItems().forEach((item) => {
      const isMatch = item === selectedItem;
      item.classList.toggle(this.activeClass, isMatch);
      if (this.useAriaPressed) {
        item.setAttribute("aria-pressed", String(isMatch));
      }
    });
  }

  // Moves the active glass droplet to `item` (useCache avoids getBoundingClientRect during scroll-spy)
  setActive(item, { instant = false, useCache = false } = {}) {
    if (!item || !this.droplet) return;

    this.activeItem = item;
    this.previewItem = item;
    this.setItemClasses(item);

    const box = (useCache && this.itemBoxes.get(item)) || this.measureItem(item);
    this.target = { ...box };
    this.scrollItemIntoView(item, instant);

    // Set base layout dimensions once per target change; animate morph purely via GPU transform
    if (this.dropletBaseW === 0 || instant || this.isReducedMotion() || this.state.w === 0) {
      this.setDropletBaseSize(box.w, box.h);
    }

    if (instant || this.isReducedMotion() || this.state.w === 0) {
      this.state.x = box.x;
      this.state.y = box.y;
      this.state.w = box.w;
      this.state.h = box.h;
      this.state.vx = 0;
      this.state.vy = 0;
      this.state.vw = 0;
      this.state.vh = 0;
      this.state.sx = 1;
      this.state.sy = 1;
      this.state.vsx = 0;
      this.state.vsy = 0;
      this.renderDroplet();
      return;
    }

    this.setDropletBaseSize(box.w, box.h);
    this.startSpringLoop();
  }

  syncLayout() {
    this.refreshMetrics();
    const targetItem = this.activeItem || this.getItems().find((el) => el.classList.contains(this.activeClass));
    if (targetItem) {
      this.setActive(targetItem, { instant: true, useCache: true });
    }
  }

  renderDroplet() {
    const { x, y, w, h, sx, sy } = this.state;
    if (isDesktopRich) {
      if (w <= 0 || h <= 0) return;
      // Restore crisp per-frame pill dimensions on desktop (zero border-radius stretch on overshoot)
      this.droplet.style.width = `${w}px`;
      this.droplet.style.height = `${h}px`;
      this.droplet.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${sx}, ${sy})`;
      return;
    }
    const baseW = this.dropletBaseW || this.target.w || w;
    const baseH = this.dropletBaseH || this.target.h || h;
    if (baseW <= 0 || baseH <= 0) return;
    // GPU-only translate + scale morph centered on the spring box (zero per-frame width/height reflows)
    const tx = x + (w - baseW) * 0.5;
    const ty = y + (h - baseH) * 0.5;
    const finalSx = sx * (w / baseW);
    const finalSy = sy * (h / baseH);
    this.droplet.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${finalSx}, ${finalSy})`;
  }

  startSpringLoop() {
    if (this.rafId !== null) return;
    this.droplet.classList.add("is-animating");
    this.lastFrameTime = performance.now();

    const tick = (now) => {
      // Clamp dt to prevent huge jumps if the browser tab was backgrounded
      const dt = Math.min((now - this.lastFrameTime) / 1000, 0.032);
      this.lastFrameTime = now;

      const s = this.state;
      const targetX = this.target.x + this.magneticOffsetX;
      const targetY = this.target.y + this.magneticOffsetY;

      // Damped harmonic spring integration for position & size
      const ax = this.stiffness * (targetX - s.x) - this.damping * s.vx;
      const ay = this.stiffness * (targetY - s.y) - this.damping * s.vy;
      const aw = this.stiffness * (this.target.w - s.w) - this.damping * s.vw;
      const ah = this.stiffness * (this.target.h - s.h) - this.damping * s.vh;

      s.vx += ax * dt;
      s.vy += ay * dt;
      s.vw += aw * dt;
      s.vh += ah * dt;

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.w += s.vw * dt;
      s.h += s.vh * dt;

      // Velocity-based liquid squash-and-stretch + tactile press swell
      const speed = Math.hypot(s.vx, s.vy);
      const stretch = Math.min(speed * 0.00028, 0.16);
      const pressSwell = this.isPressed ? 1.05 : 1;

      let targetSx = pressSwell;
      let targetSy = pressSwell;
      if (Math.abs(s.vx) >= Math.abs(s.vy)) {
        targetSx = (1 + stretch) * pressSwell;
        targetSy = (1 / Math.sqrt(1 + stretch)) * pressSwell;
      } else {
        targetSy = (1 + stretch) * pressSwell;
        targetSx = (1 / Math.sqrt(1 + stretch)) * pressSwell;
      }

      const asx = this.scaleStiffness * (targetSx - s.sx) - this.scaleDamping * s.vsx;
      const asy = this.scaleStiffness * (targetSy - s.sy) - this.scaleDamping * s.vsy;
      s.vsx += asx * dt;
      s.vsy += asy * dt;
      s.sx += s.vsx * dt;
      s.sy += s.vsy * dt;

      this.renderDroplet();

      const settled =
        !this.isPressed &&
        Math.abs(targetX - s.x) < 0.08 &&
        Math.abs(targetY - s.y) < 0.08 &&
        Math.abs(this.target.w - s.w) < 0.08 &&
        Math.abs(this.target.h - s.h) < 0.08 &&
        Math.abs(s.vx) < 0.08 &&
        Math.abs(s.vy) < 0.08 &&
        Math.abs(1 - s.sx) < 0.001 &&
        Math.abs(1 - s.sy) < 0.001;

      if (settled) {
        s.x = targetX;
        s.y = targetY;
        s.w = this.target.w;
        s.h = this.target.h;
        s.vx = s.vy = s.vw = s.vh = 0;
        s.sx = s.sy = 1;
        s.vsx = s.vsy = 0;
        this.renderDroplet();
        this.droplet.classList.remove("is-animating");
        this.rafId = null;
        return;
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  commitSelection(item, fromDrag = false) {
    if (!item) return;
    const changed = item !== this.activeItem;

    this.setActive(item);
    if (changed) {
      this.triggerHaptic();
    }
    this.onSelect?.(item, { changed, fromDrag });
  }

  bindEvents() {
    if (!this.shell || !this.droplet) return;

    // Prevent native HTML5 link-ghost dragging on <a> tabs
    this.shell.addEventListener("dragstart", (event) => event.preventDefault());

    this.shell.addEventListener("pointerenter", () => {
      this.refreshMetrics();
    });

    this.shell.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      this.refreshMetrics();
      const item = this.findItemAtPoint(event.clientX, event.clientY, true);
      if (!item) return;

      // On touch inside a horizontally scrollable 7-tab bar, let native horizontal
      // swipe scrolling handle drags instead of capturing pointer events
      if (event.pointerType === "touch" && this.isScrollable()) {
        this.isScrollTap = true;
        this.startClientX = event.clientX;
        this.startClientY = event.clientY;
        return;
      }

      this.isScrollTap = false;
      this.isPressed = true;
      this.hasDragged = false;
      this.startClientX = event.clientX;
      this.startClientY = event.clientY;
      this.previewItem = this.activeItem || item;

      this.droplet.classList.add("is-pressed");
      this.updateLightReflection(event.clientX, event.clientY);

      try {
        this.shell.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }

      if (!this.isReducedMotion()) {
        this.startSpringLoop();
      }
    });

    this.shell.addEventListener(
      "pointermove",
      (event) => {
        this.updateLightReflection(event.clientX, event.clientY);

        if (!this.isPressed) return;

        if (Math.hypot(event.clientX - this.startClientX, event.clientY - this.startClientY) > 5) {
          this.hasDragged = true;
        }

        const hovered = this.findItemAtPoint(event.clientX, event.clientY, true);
        if (!hovered) return;

        if (hovered !== this.previewItem) {
          this.previewItem = hovered;
          this.setItemClasses(hovered);
          const cachedItem = this.itemRects.get(hovered);
          if (cachedItem && this.shellRect) {
            this.target = {
              x: cachedItem.left - this.shellRect.left - this.shell.clientLeft + this.shell.scrollLeft,
              y: cachedItem.top - this.shellRect.top - this.shell.clientTop + this.shell.scrollTop,
              w: cachedItem.width,
              h: cachedItem.height,
            };
          } else {
            this.target = this.measureItem(hovered);
          }
          this.triggerHaptic();
        }

        // Subtle magnetic pull toward the finger/cursor while dragging (uses cached rect)
        if (!this.isReducedMotion()) {
          const hoveredRect = this.itemRects.get(hovered);
          if (hoveredRect) {
            const centerX = hoveredRect.left + hoveredRect.width / 2;
            const centerY = hoveredRect.top + hoveredRect.height / 2;
            this.magneticOffsetX = Math.max(-14, Math.min(14, (event.clientX - centerX) * 0.22));
            this.magneticOffsetY = Math.max(-5, Math.min(5, (event.clientY - centerY) * 0.14));
            this.startSpringLoop();
          }
        }
      },
      { passive: true }
    );

    const releasePointer = (event, cancelled = false) => {
      // Handle quick taps inside a horizontally scrollable touch pill bar
      if (this.isScrollTap) {
        this.isScrollTap = false;
        if (cancelled) return;
        const moved = Math.hypot(event.clientX - this.startClientX, event.clientY - this.startClientY);
        if (moved < 10) {
          this.lastPointerUpTime = performance.now();
          const tapped = this.findItemAtPoint(event.clientX, event.clientY);
          this.commitSelection(tapped, false);
        }
        return;
      }

      if (!this.isPressed) return;

      this.isPressed = false;
      this.magneticOffsetX = 0;
      this.magneticOffsetY = 0;
      this.droplet.classList.remove("is-pressed");

      if (this.shell.hasPointerCapture?.(event.pointerId)) {
        try {
          this.shell.releasePointerCapture(event.pointerId);
        } catch {
          // Ignore
        }
      }

      if (cancelled) {
        if (this.activeItem) this.setActive(this.activeItem);
        return;
      }

      this.lastPointerUpTime = performance.now();
      const targetItem = this.findItemAtPoint(event.clientX, event.clientY) || this.previewItem;
      this.commitSelection(targetItem, this.hasDragged);
    };

    this.shell.addEventListener("pointerup", (event) => releasePointer(event, false));
    this.shell.addEventListener("pointercancel", (event) => releasePointer(event, true));

    // Handle keyboard activation (Enter / Space) while avoiding duplicate pointer clicks
    this.shell.addEventListener("click", (event) => {
      const item = event.target.closest(this.itemSelector);
      if (!item) return;

      if (item.tagName === "A") {
        event.preventDefault();
      }

      // Skip trailing synthetic click right after pointerup already committed selection
      if (event.detail !== 0 && performance.now() - this.lastPointerUpTime < 350) {
        return;
      }

      this.commitSelection(item, false);
    });
  }
}

let filterPill = null;
let navPill = null;

const GALLERY_CATEGORIES = [
  "All",
  "Landscapes",
  "Wildlife",
  "Creative",
  "Nature",
  "Automobile",
  "Street",
];

function buildFilterBar() {
  // Always keep the exact 7 category tabs in order, appending any future custom categories
  const extraCategories = [...new Set(photoList.map((photo) => photo.category))].filter(
    (cat) => cat && !GALLERY_CATEGORIES.includes(cat)
  );
  const categories = [...GALLERY_CATEGORIES, ...extraCategories];
  filterButtonsWrap.innerHTML = "";

  categories.forEach((category) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-btn" + (category === activeCategory ? " active" : "");
    btn.textContent = category;
    btn.setAttribute("aria-pressed", String(category === activeCategory));
    filterButtonsWrap.appendChild(btn);
  });

  if (!filterPill && filterShell && glassDroplet) {
    filterPill = new LiquidGlassPill({
      shell: filterShell,
      droplet: glassDroplet,
      itemSelector: ".filter-btn",
      activeClass: "active",
      useAriaPressed: true,
      onSelect: (btn, { changed }) => {
        if (!changed && btn.textContent === activeCategory) return;
        activeCategory = btn.textContent;
        renderGalleryAnimated();
      },
    });
  }

  requestAnimationFrame(() => {
    const activeBtn = filterButtonsWrap.querySelector(".filter-btn.active");
    filterPill?.setActive(activeBtn, { instant: true });
  });
}

/* ==========================================================================
   4. GALLERY RENDERING (Row-Major Balanced Masonry + Cached DOM Card Pool)
   ========================================================================== */
let wipeOutTimer = null;
let wipeCleanupTimer = null;
let activeWipeToken = 0;
let activeWipeEndHandler = null;

// Natural aspect ratios (width / height) for zero-shift initial masonry placement;
// any newly added photos are measured automatically on load and rebalanced smoothly.
const INITIAL_ASPECT_RATIOS = {
  "images/DSC00880.jpg": 0.8,
  "images/DSC01557.jpg": 1.5004,
  "images/DSC06464.jpg": 1.5004,
  "images/DSC06408.jpg": 1.5004,
  "images/DSC01847.jpg": 1.7778,
  "images/DSC06627-Enhanced-NR.jpg": 1.5004,
  "images/DSC00933.jpg": 0.6665,
  "images/DSC06623-Enhanced-NR.jpg": 1.5004,
  "images/LE Portrait.jpg": 0.8,
  "images/LE Portrait 2.jpg": 0.8,
  "images/DSC06413.jpg": 1.5004,
  "images/DSC01546.jpg": 1.5004,
  "images/DSC02506.jpg": 1.5004,
  "images/DSC02512.jpg": 1.5004,
  "images/DSC02547.jpg": 1.5004,
  "images/1000243245.jpeg": 1.7778,
  "images/DSC01476.jpg": 0.6665,
  "images/DSC01477.jpg": 1.5004,
  "images/20261026_163857.jpeg": 1.7809,
  "images/DSC06409.jpg": 1.5004,
  "images/20261026_173942.jpeg": 1.7762,
  "images/DSC01940 (1).jpg": 1.7778,
  "images/20261026_164605.jpeg": 1.7778,
  "images/DSC06400.jpg": 1.7778,
  "images/cover.jpg": 0.8,
  "images/20260728_184343-1.jpeg": 1.7778,
  "images/20260728_184012.jpeg": 1.7762,
  "images/DSC06495.jpg": 1.5004,
  "images/DSC00916.jpg": 0.6665,
  "images/DSC02495-Enhanced-NR.jpg": 1.7778,
  "images/20260824_173022.jpeg": 1.7778,
  "images/PM 1.jpg": 1.5,
  "images/PM 3.jpg": 1.5,
  "images/PM 4.jpg": 1.5,
};

// Cached DOM card pool keyed by photo.src so tab switching reuses existing nodes
const cardCache = new Map();
let activeMasonryColCount = 0;
let masonryRelayoutRaf = null;

function getMasonryColumnCount() {
  if (window.matchMedia("(max-width: 768px)").matches) return 1;
  if (window.matchMedia("(min-width: 1440px)").matches) return 4;
  return 3;
}

function scheduleMasonryRelayout() {
  if (masonryRelayoutRaf !== null) return;
  masonryRelayoutRaf = requestAnimationFrame(() => {
    masonryRelayoutRaf = null;
    if (visiblePhotos.length > 0) {
      layoutVisiblePhotosInMasonry();
    }
  });
}

function getOrCreateCardSlot(photo) {
  const cached = cardCache.get(photo.src);
  if (cached) return cached;

  const fullSrc = getSafeSrc(photo.src, photo.category);
  const gridSrc = getVariantSrc(photo.src, "grid") || fullSrc;
  // Desktop uses crisp /images/grid/ copy under live CSS blur; mobile uses pre-baked ~160px /images/glow/
  const glowSrc = isDesktopRich
    ? gridSrc
    : getVariantSrc(photo.src, "glow") || gridSrc;
  const hasExplicitDims = Boolean(photo.w && photo.h);
  const initialRatio = hasExplicitDims
    ? photo.w / photo.h
    : INITIAL_ASPECT_RATIOS[photo.src] || 1.333;

  // Outer slot holds the pre-blurred glow backdrop (behind) + crisp card (front)
  const slot = document.createElement("div");
  slot.className = "photo-slot";
  slot.dataset.ratio = initialRatio.toFixed(4);
  slot.dataset.glowSrc = glowSrc;
  slot.dataset.rimSrc = gridSrc;
  slot.dataset.fullSrc = fullSrc;
  slot.style.aspectRatio = hasExplicitDims
    ? `${photo.w} / ${photo.h}`
    : String(initialRatio);

  // Pre-blurred ~160px ambient glow asset (~2 KB, zero live CSS blur filter); lazy-loaded on activation
  const auraImg = document.createElement("img");
  auraImg.className = "photo-aura";
  auraImg.alt = "";
  auraImg.setAttribute("aria-hidden", "true");
  auraImg.decoding = "async";
  auraImg.addEventListener(
    "error",
    () => {
      const currentSrc = auraImg.getAttribute("src");
      if (currentSrc && !currentSrc.startsWith("data:") && currentSrc !== gridSrc) {
        auraImg.src = gridSrc;
      }
    },
    { once: true }
  );

  const card = document.createElement("button");
  card.type = "button";
  card.className = "photo-card";
  card.setAttribute("aria-label", `Open ${photo.category} photograph in lightbox`);

  // Crisp gallery card always uses lightweight /images/grid/ copy (no srcset bypass on 3x DPR phones)
  // Full-resolution photo stays in data-full-src / photo.src strictly for lightbox & EXIF reading
  const media = document.createElement("div");
  media.className = "photo-media";

  const img = document.createElement("img");
  img.src = gridSrc;
  img.dataset.fullSrc = fullSrc;
  img.alt = `${photo.category} photograph`;
  img.decoding = "async";
  img.loading = "lazy";
  if (hasExplicitDims) {
    img.width = photo.w;
    img.height = photo.h;
  }

  img.addEventListener("load", () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      const trueRatio = img.naturalWidth / img.naturalHeight;
      const prevRatio = parseFloat(slot.dataset.ratio || "1.333");
      if (Math.abs(trueRatio - prevRatio) > 0.02) {
        slot.dataset.ratio = trueRatio.toFixed(4);
        slot.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
        img.width = img.naturalWidth;
        img.height = img.naturalHeight;
        // Never tear down / rebuild masonry DOM mid-scroll on 1-column mobile or when w/h already locked ratio
        if (getMasonryColumnCount() > 1 && !hasExplicitDims && Math.abs(trueRatio - prevRatio) > 0.05) {
          scheduleMasonryRelayout();
        }
      }
    }
  });

  img.addEventListener("error", () => {
    // Always retry full-res /images/ once before falling back to the SVG placeholder
    if (img.dataset.triedFull !== "1" && gridSrc !== fullSrc) {
      img.dataset.triedFull = "1";
      img.src = fullSrc;
      return;
    }
    const fallback = createFallbackSvg(photo.category);
    img.src = fallback;
    slot.dataset.glowSrc = fallback;
    slot.dataset.rimSrc = fallback;
    if (auraImg.hasAttribute("src")) {
      auraImg.src = fallback;
      auraImg.dataset.loadedSrc = fallback;
    }
    if (activeRimSlot === slot && sharedRimImg) {
      sharedRimImg.dataset.src = fallback;
      sharedRimImg.src = fallback;
    }
  });

  media.appendChild(img);
  card.append(media);

  // Trigger adaptive ambient glow + shared rim on desktop pointer hover (mouse/pen)
  card.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch") return;
    activateCardAmbient(slot);
    activatePageAmbientWash(slot.dataset.glowSrc || glowSrc);
  });

  card.addEventListener("pointerleave", () => {
    deactivateCardAmbient(slot);
    if (!galleryGrid.querySelector(".photo-slot.is-ambient-active")) {
      if (ambientWashA) ambientWashA.classList.remove("is-visible");
      if (ambientWashB) ambientWashB.classList.remove("is-visible");
    }
  });

  card.addEventListener("click", () => {
    clearAllAmbientLighting();
    const currentVisibleIdx = Number(slot.dataset.visibleIndex || 0);
    openLightbox(currentVisibleIdx);
  });

  slot.append(auraImg, card);
  cardCache.set(photo.src, slot);
  return slot;
}

function layoutVisiblePhotosInMasonry() {
  const colCount = getMasonryColumnCount();
  activeMasonryColCount = colCount;

  const cols = [];
  const colHeights = new Array(colCount).fill(0);
  const frag = document.createDocumentFragment();

  for (let c = 0; c < colCount; c += 1) {
    const col = document.createElement("div");
    col.className = "masonry-col";
    cols.push(col);
    frag.appendChild(col);
  }

  // Row-major placement: assign each sequential photo to the shortest column
  // so color harmony flows naturally left-to-right and top-to-bottom.
  visiblePhotos.forEach((photo, index) => {
    const slot = getOrCreateCardSlot(photo);
    slot.dataset.visibleIndex = String(index);

    let shortestIdx = 0;
    for (let c = 1; c < colCount; c += 1) {
      if (colHeights[c] < colHeights[shortestIdx]) {
        shortestIdx = c;
      }
    }

    const ratio = parseFloat(slot.dataset.ratio || "1.333");
    const waveOffset = Math.min((Math.floor(index / colCount) + shortestIdx) * 24, 140);
    slot.style.setProperty("--wave-delay", `${waveOffset}ms`);

    cols[shortestIdx].appendChild(slot);
    colHeights[shortestIdx] += (1 / Math.max(ratio, 0.35)) + 0.08;
  });

  galleryGrid.replaceChildren(frag);
  refreshNavSectionCache?.();
}

function parseCssDurationMs(varName, fallbackMs) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (!raw) return fallbackMs;
  const num = parseFloat(raw);
  if (!Number.isFinite(num)) return fallbackMs;
  return raw.endsWith("ms") ? num : num * 1000;
}

function cleanupWipeClasses() {
  if (activeWipeEndHandler) {
    galleryGrid.removeEventListener("animationend", activeWipeEndHandler);
    activeWipeEndHandler = null;
  }
  galleryGrid.classList.remove("is-wiping-out", "is-wiping-in");
  galleryGrid.style.transition = "";
  galleryGrid.style.minHeight = "";
  refreshMobileProgressThread?.();
}

let countWipeOutTimer = null;
let countWipeCleanupTimer = null;
let activeCountWipeToken = 0;
let activeCountEndHandler = null;

function formatGalleryCountText(count, category) {
  const label = category === "All" ? "all categories" : category;
  return `Showing ${count} ${count === 1 ? "photograph" : "photographs"} in ${label}`;
}

function cleanupCountWipeClasses() {
  if (activeCountEndHandler && galleryCountMask) {
    galleryCountMask.removeEventListener("animationend", activeCountEndHandler);
    activeCountEndHandler = null;
  }
  galleryCountMask?.classList.remove("is-count-wiping-out", "is-count-wiping-in");
}

function animateGalleryCountSwap(nextText) {
  if (!galleryStatus || !galleryCountMask) return;
  if (galleryStatus.textContent === nextText) return;

  // Cancel any active count wipe cleanly so rapid tab switching never gets stuck
  activeCountWipeToken += 1;
  const token = activeCountWipeToken;
  clearTimeout(countWipeOutTimer);
  clearTimeout(countWipeCleanupTimer);
  if (activeCountEndHandler) {
    galleryCountMask.removeEventListener("animationend", activeCountEndHandler);
    activeCountEndHandler = null;
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const outMs = reducedMotion ? 160 : parseCssDurationMs("--count-wipe-out-duration", 200);
  const inMs = reducedMotion ? 160 : parseCssDurationMs("--count-wipe-in-duration", 370);

  galleryCountMask.classList.remove("is-count-wiping-in", "is-count-wiping-out");
  void galleryCountMask.offsetWidth;
  galleryCountMask.classList.add("is-count-wiping-out");

  countWipeOutTimer = setTimeout(() => {
    if (token !== activeCountWipeToken) return;

    galleryStatus.textContent = nextText;

    galleryCountMask.classList.remove("is-count-wiping-out", "is-count-wiping-in");
    void galleryCountMask.offsetWidth;
    galleryCountMask.classList.add("is-count-wiping-in");

    activeCountEndHandler = (event) => {
      if (event.target !== galleryCountMask || token !== activeCountWipeToken) return;
      clearTimeout(countWipeCleanupTimer);
      cleanupCountWipeClasses();
    };

    galleryCountMask.addEventListener("animationend", activeCountEndHandler);
    countWipeCleanupTimer = setTimeout(() => {
      if (token !== activeCountWipeToken) return;
      cleanupCountWipeClasses();
    }, inMs + 120);
  }, outMs);
}

function renderGalleryAnimated() {
  clearAllAmbientLighting();

  const nextList =
    activeCategory === "All"
      ? photoList
      : photoList.filter((photo) => photo.category === activeCategory);
  animateGalleryCountSwap(formatGalleryCountText(nextList.length, activeCategory));

  // Cancel any in-progress wipe so rapid tab clicks or fast dragging never glitch
  activeWipeToken += 1;
  const token = activeWipeToken;
  clearTimeout(wipeOutTimer);
  clearTimeout(wipeCleanupTimer);
  if (activeWipeEndHandler) {
    galleryGrid.removeEventListener("animationend", activeWipeEndHandler);
    activeWipeEndHandler = null;
  }

  // Lock current height during wipe-out so clearing the grid never collapses the page
  const lockedHeight = galleryGrid.offsetHeight;
  if (lockedHeight > 0) {
    galleryGrid.style.transition = "";
    galleryGrid.style.minHeight = `${lockedHeight}px`;
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const outMs = reducedMotion ? 160 : parseCssDurationMs("--wipe-out-duration", 200);
  const inMs = reducedMotion ? 200 : parseCssDurationMs("--wipe-duration", 500);

  galleryGrid.classList.remove("is-wiping-in", "is-wiping-out");
  void galleryGrid.offsetWidth;
  galleryGrid.classList.add("is-wiping-out");

  wipeOutTimer = setTimeout(() => {
    if (token !== activeWipeToken) return;

    renderGallery({ skipCountUpdate: true });

    // Smoothly transition min-height from the old category height to the new one
    galleryGrid.style.transition = "";
    galleryGrid.style.minHeight = "";
    const nextHeight = galleryGrid.offsetHeight;
    if (lockedHeight > 0 && nextHeight > 0 && lockedHeight !== nextHeight) {
      galleryGrid.style.minHeight = `${lockedHeight}px`;
      void galleryGrid.offsetWidth;
      galleryGrid.style.transition = "min-height var(--wipe-duration) var(--wipe-ease)";
      galleryGrid.style.minHeight = `${nextHeight}px`;
    }

    galleryGrid.classList.remove("is-wiping-out", "is-wiping-in");
    void galleryGrid.offsetWidth;
    galleryGrid.classList.add("is-wiping-in");

    activeWipeEndHandler = (event) => {
      if (event.target !== galleryGrid || token !== activeWipeToken) return;
      clearTimeout(wipeCleanupTimer);
      cleanupWipeClasses();
    };

    galleryGrid.addEventListener("animationend", activeWipeEndHandler);
    // Safety fallback in case animationend doesn't fire (e.g., backgrounded tab)
    wipeCleanupTimer = setTimeout(() => {
      if (token !== activeWipeToken) return;
      cleanupWipeClasses();
    }, inMs + 160);
  }, outMs);
}

function renderGallery({ skipCountUpdate = false } = {}) {
  clearAllAmbientLighting();
  visiblePhotos =
    activeCategory === "All"
      ? photoList
      : photoList.filter((photo) => photo.category === activeCategory);

  if (!skipCountUpdate) {
    galleryStatus.textContent = formatGalleryCountText(visiblePhotos.length, activeCategory);
  }

  if (visiblePhotos.length === 0) {
    galleryGrid.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "empty-state liquid-glass";
    empty.innerHTML = `
      <p>No photos found in this category. Update <code>PHOTOS</code> in <code>photos.js</code>.</p>
    `;
    galleryGrid.appendChild(empty);
    return;
  }

  layoutVisiblePhotosInMasonry();

  // Update mobile scroll-focus ambient highlight & mobile scroll polish after gallery renders
  refreshTouchScrollFocus?.();
  refreshMobileOpticalSettle?.();
  refreshMobileProgressThread?.();
}

/* ==========================================================================
   4A. MOBILE-ONLY SCROLL POLISH (OPTICAL FOCUS SETTLE & PROGRESS THREAD)
   Non-overlapping with isDesktopRich; skips entirely under reduced motion.
   ========================================================================== */
let refreshMobileOpticalSettle = null;
let refreshMobileProgressThread = null;

function initMobileOpticalSettle() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (isDesktopRich || reducedMotion || !("IntersectionObserver" in window)) return;

  const observedSlots = new WeakSet();
  const settleObserver = new IntersectionObserver(
    (entries) => {
      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
          entry.target.classList.add("is-settled");
          settleObserver.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.08, rootMargin: "0px 0px -4% 0px" }
  );

  // Enable initial scale/opacity state strictly after observer initialization succeeds
  document.documentElement.classList.add("mobile-optical-enabled");

  function syncSlots() {
    const vh = window.innerHeight;
    galleryGrid.querySelectorAll(".photo-slot:not(.is-settled)").forEach((slot) => {
      if (slot.getBoundingClientRect().top < vh) {
        slot.classList.add("is-settled");
        settleObserver.unobserve(slot);
      } else if (!observedSlots.has(slot)) {
        observedSlots.add(slot);
        settleObserver.observe(slot);
      }
    });
  }

  refreshMobileOpticalSettle = syncSlots;
  syncSlots();
}

function initMobileProgressThread() {
  const threadEl = document.querySelector(".mobile-progress-thread");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!threadEl || isDesktopRich || reducedMotion) return;

  // Prefer off-main-thread CSS scroll-driven animation when supported
  if (window.CSS && typeof CSS.supports === "function" && CSS.supports("animation-timeline", "scroll()")) {
    return;
  }

  let rafPending = false;

  function updateProgress() {
    rafPending = false;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = maxScroll <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / maxScroll));
    threadEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }

  function scheduleUpdate() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(updateProgress);
  }

  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  refreshMobileProgressThread = updateProgress;
  updateProgress();
}

/* ==========================================================================
   4B. MOBILE SCROLL-FOCUS AMBIENT LIGHTING & ADAPTIVE OUTLINE ((hover: none))
   Tracks which gallery photo is closest to the vertical center of the screen
   on touch devices and illuminates it with the adaptive halo & outline.
   ========================================================================== */
let refreshTouchScrollFocus = null;

function initTouchScrollFocusAmbient() {
  const touchOnlyQuery = window.matchMedia("(hover: none)");
  const visibleSlots = new Set();
  const TOUCH_FOCUS_SETTLE_MS = 120;
  const TOUCH_SCALE_SETTLE_MS = 200;
  let slotObserver = null;
  let focusSettleTimer = null;
  let scaleSettleTimer = null;
  let activeFocusSlot = null;
  let lastScrollEventTime = 0;

  function fadeOutActiveFocusDuringScroll({ immediate = false } = {}) {
    if (scaleSettleTimer !== null) {
      clearTimeout(scaleSettleTimer);
      scaleSettleTimer = null;
    }
    if (activeFocusSlot) {
      deactivateCardAmbient(activeFocusSlot, { immediate });
      activeFocusSlot = null;
    } else if (immediate && activeRimSlot) {
      deactivateCardAmbient(activeRimSlot, { immediate: true });
    }
    ambientWashA?.classList.remove("is-visible");
    ambientWashB?.classList.remove("is-visible");
  }

  function checkFocusSettle() {
    focusSettleTimer = null;
    if (
      !touchOnlyQuery.matches ||
      lightbox.classList.contains("open") ||
      document.documentElement.classList.contains("debug-no-glow")
    ) {
      return;
    }
    const elapsed = performance.now() - lastScrollEventTime;
    if (elapsed < TOUCH_FOCUS_SETTLE_MS) {
      focusSettleTimer = setTimeout(checkFocusSettle, TOUCH_FOCUS_SETTLE_MS - elapsed);
      return;
    }
    evaluateCenteredSlot();
  }

  function evaluateCenteredSlot() {
    focusSettleTimer = null;

    if (
      !touchOnlyQuery.matches ||
      lightbox.classList.contains("open") ||
      document.documentElement.classList.contains("debug-no-glow")
    ) {
      return;
    }

    const viewportCenter = window.innerHeight * 0.48;
    const minBand = window.innerHeight * 0.12;
    const maxBand = window.innerHeight * 0.88;

    let bestSlot = null;
    let bestDist = Infinity;

    visibleSlots.forEach((slot) => {
      if (!slot.isConnected) {
        visibleSlots.delete(slot);
        return;
      }
      const rect = slot.getBoundingClientRect();
      const slotCenter = rect.top + rect.height / 2;
      if (slotCenter < minBand || slotCenter > maxBand) return;

      const dist = Math.abs(slotCenter - viewportCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestSlot = slot;
      }
    });

    if (bestSlot === activeFocusSlot) return;

    clearTimeout(scaleSettleTimer);
    scaleSettleTimer = null;
    if (activeFocusSlot) {
      deactivateCardAmbient(activeFocusSlot);
    }

    activeFocusSlot = bestSlot;

    if (bestSlot) {
      activateCardAmbient(bestSlot);
      const glowSrc = bestSlot.dataset.glowSrc;
      if (glowSrc) {
        activatePageAmbientWash(glowSrc);
      }
      // Subtle image scale strictly after scroll has settled >180ms to avoid tile re-rasterization
      scaleSettleTimer = setTimeout(() => {
        scaleSettleTimer = null;
        if (
          bestSlot === activeFocusSlot &&
          touchOnlyQuery.matches &&
          bestSlot.classList.contains("is-ambient-active") &&
          !lightbox.classList.contains("open")
        ) {
          bestSlot.classList.add("is-settled-focus");
        }
      }, TOUCH_SCALE_SETTLE_MS);
    } else {
      if (ambientWashA) ambientWashA.classList.remove("is-visible");
      if (ambientWashB) ambientWashB.classList.remove("is-visible");
    }
  }

  function scheduleTouchFocusSettle() {
    if (!touchOnlyQuery.matches || document.documentElement.classList.contains("debug-no-glow")) {
      return;
    }

    lastScrollEventTime = performance.now();

    // Immediately clear active focus once while flinging (no leaving blur/rim mid-scroll)
    if (activeFocusSlot || activeRimSlot) {
      fadeOutActiveFocusDuringScroll({ immediate: true });
    }

    // Fallback debounce (~120ms) for browsers or gestures that do not fire scrollend
    if (focusSettleTimer !== null) {
      clearTimeout(focusSettleTimer);
    }
    focusSettleTimer = setTimeout(checkFocusSettle, TOUCH_FOCUS_SETTLE_MS);
  }

  function handleTouchScrollEnd() {
    if (!touchOnlyQuery.matches || document.documentElement.classList.contains("debug-no-glow")) {
      return;
    }
    if (focusSettleTimer !== null) {
      clearTimeout(focusSettleTimer);
      focusSettleTimer = null;
    }
    evaluateCenteredSlot();
  }

  function observeCurrentSlots() {
    clearTimeout(focusSettleTimer);
    focusSettleTimer = null;
    clearTimeout(scaleSettleTimer);
    scaleSettleTimer = null;
    if (
      activeFocusSlot ||
      activeRimSlot ||
      ambientWashA?.classList.contains("is-visible") ||
      ambientWashB?.classList.contains("is-visible")
    ) {
      clearAllAmbientLighting();
    }
    visibleSlots.clear();
    activeFocusSlot = null;
    lastScrollEventTime = 0;

    if (slotObserver) {
      slotObserver.disconnect();
    }

    if (!touchOnlyQuery.matches || !("IntersectionObserver" in window)) return;

    // Maintain visibleSlots set ONLY (threshold: 0, zero mid-fling focus work on crossings)
    slotObserver = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i += 1) {
          const entry = entries[i];
          if (entry.isIntersecting) {
            visibleSlots.add(entry.target);
          } else {
            visibleSlots.delete(entry.target);
          }
        }
      },
      { threshold: 0 }
    );

    galleryGrid.querySelectorAll(".photo-slot").forEach((slot) => slotObserver.observe(slot));
    focusSettleTimer = setTimeout(evaluateCenteredSlot, TOUCH_FOCUS_SETTLE_MS);
  }

  refreshTouchScrollFocus = observeCurrentSlots;
  onScrollTouchFocus = scheduleTouchFocusSettle;

  window.addEventListener("scrollend", handleTouchScrollEnd, { passive: true });

  touchOnlyQuery.addEventListener("change", () => {
    cachedAmbientFadeOutMs = parseCssDurationMs("--ambient-fade-out", 850);
    clearAllAmbientLighting();
    observeCurrentSlots();
  });

  observeCurrentSlots();
}

/* ==========================================================================
   5. AUTOMATIC EXIF METADATA EXTRACTION & CACHING (Lightbox Only)
   Parses FocalLength, FNumber, ExposureTime, and ISO on demand using exifr
   and caches results per image path so reopening or swiping back is instant.
   If no EXIF exists (or reading fails), the metadata pill stays hidden.
   ========================================================================== */
const exifCache = new Map();

function formatFocalLength(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  const rounded = Number.isInteger(value) ? value : Number(value.toFixed(1));
  return `${rounded}mm`;
}

function formatAperture(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  const rounded = Number.isInteger(value) ? value : Number(value.toFixed(1));
  return `f/${rounded}`;
}

function formatShutterSpeed(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;

  // Long exposures (1s or longer)
  if (value >= 1) {
    const secs = Number.isInteger(value) ? value : Number(value.toFixed(1));
    return `${secs}s`;
  }

  // Fast shutter speeds expressed as clean fractions (e.g., 1/500s)
  const inverse = 1 / value;
  const roundedDenom = Math.round(inverse);
  if (roundedDenom >= 2 && Math.abs(inverse - roundedDenom) <= 0.15) {
    return `1/${roundedDenom}s`;
  }

  return `${Number(value.toFixed(1))}s`;
}

function formatIso(value) {
  const num = Array.isArray(value) ? value[0] : value;
  if (typeof num !== "number" || !Number.isFinite(num) || num <= 0) return null;
  return `ISO ${Math.round(num)}`;
}

function formatExifSummary(rawExif) {
  if (!rawExif || typeof rawExif !== "object") return null;

  const parts = [
    formatFocalLength(rawExif.FocalLength),
    formatAperture(rawExif.FNumber),
    formatShutterSpeed(rawExif.ExposureTime),
    formatIso(rawExif.ISO ?? rawExif.ISOSpeedRatings),
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" · ") : null;
}

async function loadAndRenderExif(imageSrc) {
  // Always hide cleanly before/during lookup so no empty pill or placeholder shows
  lightboxExifPill.hidden = true;
  lightboxExifText.textContent = "";

  if (!imageSrc || typeof window.exifr === "undefined") return;

  // Return immediately from memory cache if already parsed
  if (exifCache.has(imageSrc)) {
    const cached = exifCache.get(imageSrc);
    if (
      cached &&
      lightbox.classList.contains("open") &&
      lightboxImg.dataset.activeSrc === imageSrc
    ) {
      lightboxExifText.textContent = cached;
      lightboxExifPill.hidden = false;
    }
    return;
  }

  try {
    const raw = await window.exifr.parse(imageSrc, {
      pick: ["FocalLength", "FNumber", "ExposureTime", "ISO", "ISOSpeedRatings"],
    });
    const formatted = formatExifSummary(raw);
    exifCache.set(imageSrc, formatted);

    // Ensure the user hasn't closed or swiped to another photo while parsing
    if (
      formatted &&
      lightbox.classList.contains("open") &&
      lightboxImg.dataset.activeSrc === imageSrc
    ) {
      lightboxExifText.textContent = formatted;
      lightboxExifPill.hidden = false;
    }
  } catch {
    // Silent fallback when EXIF is missing or unreadable
    exifCache.set(imageSrc, null);
  }
}

/* ==========================================================================
   6. FULL-SCREEN LIGHTBOX (Keyboard Arrows, Esc & Mobile Swipe Gestures)
   ========================================================================== */
function updateLightbox() {
  const photo = visiblePhotos[currentIndex];
  if (!photo) return;

  const safeSrc = getSafeSrc(photo.src, photo.category);
  lightboxImg.dataset.activeSrc = safeSrc;
  lightboxImg.src = safeSrc;
  lightboxImg.alt = `${photo.category} photograph`;
  lightboxImg.onerror = () => {
    lightboxImg.src = createFallbackSvg(photo.category);
  };

  lightboxCategory.textContent = photo.category;
  lightboxCounter.textContent = `${currentIndex + 1} / ${visiblePhotos.length}`;

  const multiple = visiblePhotos.length > 1;
  lightboxPrevBtn.hidden = !multiple;
  lightboxNextBtn.hidden = !multiple;

  loadAndRenderExif(safeSrc);
}

function openLightbox(index) {
  currentIndex = index;
  updateLightbox();
  lightbox.classList.add("open");
  lightbox.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  lightboxCloseBtn.focus();
}

function closeLightbox() {
  lightbox.classList.remove("open");
  lightbox.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  refreshTouchScrollFocus?.();
}

function stepPhoto(delta) {
  if (visiblePhotos.length <= 1) return;
  const total = visiblePhotos.length;
  currentIndex = (currentIndex + delta + total) % total;
  updateLightbox();
}

lightboxCloseBtn.addEventListener("click", closeLightbox);
lightboxPrevBtn.addEventListener("click", () => stepPhoto(-1));
lightboxNextBtn.addEventListener("click", () => stepPhoto(1));

lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) closeLightbox();
});

// Desktop keyboard navigation
document.addEventListener("keydown", (event) => {
  if (!lightbox.classList.contains("open")) return;
  if (event.key === "Escape") closeLightbox();
  if (event.key === "ArrowLeft") stepPhoto(-1);
  if (event.key === "ArrowRight") stepPhoto(1);
});

// Mobile left/right swipe gestures
let touchStartX = 0;
let touchStartY = 0;

lightboxStage.addEventListener(
  "touchstart",
  (event) => {
    if (event.touches.length !== 1) return;
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  },
  { passive: true }
);

lightboxStage.addEventListener(
  "touchend",
  (event) => {
    if (!lightbox.classList.contains("open") || event.changedTouches.length !== 1) return;

    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;

    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      stepPhoto(dx < 0 ? 1 : -1);
    }
  },
  { passive: true }
);

/* ==========================================================================
   7. HERO GLASS SHEEN, TYPEWRITER TAGLINE & ACTIVE NAV HIGHLIGHTING
   ========================================================================== */
function initWordmarkSheen() {
  if (!heroSection || !heroWordmark) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let cachedWordmarkRect = null;

  function cacheWordmarkRect() {
    cachedWordmarkRect = heroWordmark.getBoundingClientRect();
  }

  heroSection.addEventListener("pointerenter", cacheWordmarkRect, { passive: true });
  heroSection.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch") return;
      if (!cachedWordmarkRect) cacheWordmarkRect = heroWordmark.getBoundingClientRect();
      if (cachedWordmarkRect.width <= 0 || cachedWordmarkRect.height <= 0) return;
      const x = ((event.clientX - cachedWordmarkRect.left) / cachedWordmarkRect.width) * 100;
      const y = ((event.clientY - cachedWordmarkRect.top) / cachedWordmarkRect.height) * 100;
      heroWordmark.style.setProperty("--sheen-x", `${Math.max(-20, Math.min(120, x))}%`);
      heroWordmark.style.setProperty("--sheen-y", `${Math.max(-20, Math.min(120, y))}%`);
    },
    { passive: true }
  );

  heroSection.addEventListener("pointerleave", () => {
    cachedWordmarkRect = null;
    heroWordmark.style.setProperty("--sheen-x", "50%");
    heroWordmark.style.setProperty("--sheen-y", "35%");
  });
}

function initHeroTypewriter() {
  if (!heroTypewriter || HERO_TAGLINES.length === 0) return;

  const typewriterCursor = document.querySelector(".typewriter-cursor");

  // Show a static phrase when reduced motion is preferred
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    heroTypewriter.textContent = HERO_TAGLINES[0];
    return;
  }

  let phraseIndex = 0;
  let charIndex = HERO_TAGLINES[0].length;
  let isDeleting = false;
  let typewriterTimer = null;
  let isPaused = isDesktopRich ? document.hidden : !isHeroInView || document.hidden;

  heroTypewriter.textContent = HERO_TAGLINES[0];
  typewriterCursor?.classList.toggle("is-paused", isPaused);

  function scheduleNext(delayMs) {
    clearTimeout(typewriterTimer);
    typewriterTimer = null;
    if (isPaused) return;
    typewriterTimer = setTimeout(tick, delayMs);
  }

  function tick() {
    typewriterTimer = null;
    if (isPaused) return;

    const currentPhrase = HERO_TAGLINES[phraseIndex];

    if (!isDeleting) {
      if (charIndex < currentPhrase.length) {
        charIndex += 1;
        heroTypewriter.textContent = currentPhrase.slice(0, charIndex);
        scheduleNext(TYPEWRITER_TYPE_MS);
      } else {
        isDeleting = true;
        scheduleNext(TYPEWRITER_PAUSE_MS);
      }
    } else if (charIndex > 0) {
      charIndex -= 1;
      heroTypewriter.textContent = currentPhrase.slice(0, charIndex);
      scheduleNext(TYPEWRITER_DELETE_MS);
    } else {
      isDeleting = false;
      phraseIndex = (phraseIndex + 1) % HERO_TAGLINES.length;
      scheduleNext(TYPEWRITER_GAP_MS);
    }
  }

  onHeroVisibilityChange = (paused) => {
    if (paused === isPaused) return;
    isPaused = paused;
    typewriterCursor?.classList.toggle("is-paused", paused);
    if (paused) {
      clearTimeout(typewriterTimer);
      typewriterTimer = null;
    } else {
      scheduleNext(TYPEWRITER_GAP_MS);
    }
  };

  // Start after pausing on the initial phrase (if hero is visible)
  if (!isPaused) {
    typewriterTimer = setTimeout(() => {
      typewriterTimer = null;
      if (isPaused) return;
      isDeleting = true;
      tick();
    }, TYPEWRITER_PAUSE_MS);
  }
}

function initNavController() {
  if (!navbar || !navDroplet || !navLinks) return;

  const links = [...navLinks.querySelectorAll("a[href^='#']")];
  const sections = links
    .map((link) => ({
      link,
      section: document.querySelector(link.getAttribute("href")),
    }))
    .filter((entry) => Boolean(entry.section));

  let cachedSectionBounds = [];
  let cachedTriggerOffset = window.innerHeight * 0.3;
  let cachedBottomScrollY = 0;

  // Cache ordered document offsets (recomputed only on load, width resize, orientation, masonry change)
  function computeSectionCache() {
    const sy = window.scrollY;
    cachedSectionBounds = sections
      .map((entry) => {
        const rect = entry.section.getBoundingClientRect();
        return {
          link: entry.link,
          top: rect.top + sy,
          bottom: rect.bottom + sy,
        };
      })
      .sort((a, b) => a.top - b.top);
    cachedTriggerOffset = window.innerHeight * 0.3;
    cachedBottomScrollY = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight - 24
    );
  }

  refreshNavSectionCache = computeSectionCache;

  let isScrollSpyLocked = false;
  let scrollSpyLockTimer = null;
  let suppressScrollSpyUntil = 0;
  let navSpyDebounceTimer = null;
  let pendingNavEntry = null;

  function releaseScrollSpyLock() {
    clearTimeout(scrollSpyLockTimer);
    scrollSpyLockTimer = null;
    isScrollSpyLocked = false;
    // Brief grace window prevents immediate observer/scroll overwrite right after landing
    suppressScrollSpyUntil = performance.now() + 90;
  }

  navPill = new LiquidGlassPill({
    shell: navbar,
    droplet: navDroplet,
    itemSelector: ".nav-links a",
    activeClass: "is-active",
    useAriaPressed: false,
    onSelect: (linkEl) => {
      clearTimeout(navSpyDebounceTimer);
      navSpyDebounceTimer = null;
      pendingNavEntry = null;

      const targetId = linkEl.getAttribute("href");
      const targetSection = targetId ? document.querySelector(targetId) : null;
      if (!targetSection) return;

      // Lock scroll-spy cleanly until smooth scroll finishes (scrollend + fallback)
      clearTimeout(scrollSpyLockTimer);
      isScrollSpyLocked = true;
      scrollSpyLockTimer = setTimeout(releaseScrollSpyLock, 1200);

      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      targetSection.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
      if (reducedMotion) {
        releaseScrollSpyLock();
      }
    },
  });

  // Cache metrics, position the nav droplet cleanly, and cache initial section offsets
  requestAnimationFrame(() => {
    navPill.refreshMetrics();
    const initialLink = navLinks.querySelector("a.is-active") || links[0];
    navPill.setActive(initialLink, { instant: true, useCache: true });
    computeSectionCache();
  });

  function getActiveSectionEntry(scrollY) {
    if (cachedSectionBounds.length === 0) return null;

    if (scrollY <= 24) {
      return cachedSectionBounds[0];
    }

    if (cachedBottomScrollY > 0 && scrollY >= cachedBottomScrollY) {
      return cachedSectionBounds[cachedSectionBounds.length - 1];
    }

    // Deterministic trigger line ~30% down from the top of the viewport using cached offsets
    const triggerDocY = scrollY + cachedTriggerOffset;
    for (const entry of cachedSectionBounds) {
      if (entry.top <= triggerDocY && entry.bottom > triggerDocY) {
        return entry;
      }
    }

    let fallback = cachedSectionBounds[0];
    for (const entry of cachedSectionBounds) {
      if (entry.top <= triggerDocY) {
        fallback = entry;
      }
    }
    return fallback;
  }

  function updateActiveSectionFromScroll(scrollY = window.scrollY, velocityPxPerMs = 0) {
    if (
      isScrollSpyLocked ||
      performance.now() < suppressScrollSpyUntil ||
      navPill.isPressed
    ) {
      return;
    }

    const currentEntry = getActiveSectionEntry(scrollY);
    if (!currentEntry || currentEntry.link === navPill.activeItem) {
      if (pendingNavEntry && currentEntry?.link === navPill.activeItem) {
        clearTimeout(navSpyDebounceTimer);
        navSpyDebounceTimer = null;
        pendingNavEntry = null;
      }
      return;
    }

    // Debounce rapid flick scrolls on mobile/touch; update immediately on desktop
    if (!isDesktopRich && velocityPxPerMs > 0.7) {
      pendingNavEntry = currentEntry;
      clearTimeout(navSpyDebounceTimer);
      navSpyDebounceTimer = setTimeout(() => {
        navSpyDebounceTimer = null;
        if (
          !isScrollSpyLocked &&
          !navPill.isPressed &&
          pendingNavEntry &&
          pendingNavEntry.link !== navPill.activeItem
        ) {
          navPill.setActive(pendingNavEntry.link, { useCache: true });
        }
        pendingNavEntry = null;
      }, 90);
      return;
    }

    clearTimeout(navSpyDebounceTimer);
    navSpyDebounceTimer = null;
    pendingNavEntry = null;
    navPill.setActive(currentEntry.link, { useCache: true });
  }

  onScrollNavSpy = updateActiveSectionFromScroll;

  // Release scroll-spy lock cleanly once smooth scroll finishes without overwriting landed tab
  window.addEventListener("scrollend", () => {
    if (isScrollSpyLocked) {
      releaseScrollSpyLock();
    }
  });
}

/* ==========================================================================
   8. CONTACT BOX LIQUID RIPPLE CANVAS & INTERACTIVE GLASS TABS
   ========================================================================== */
function initContactRipples() {
  if (!contactPanel || !contactRippleCanvas) return;

  const ctx = contactRippleCanvas.getContext("2d");
  if (!ctx) return;

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ripples = [];
  let rafId = null;
  let lastSpawnX = -999;
  let lastSpawnY = -999;
  let panelWidth = 0;
  let panelHeight = 0;
  let cachedPanelRect = null;
  let isContactInView = true;
  let lastViewportWidthForCanvas = window.innerWidth;

  function stopRippleLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    ripples.length = 0;
    if (panelWidth > 0 && panelHeight > 0) {
      ctx.clearRect(0, 0, panelWidth, panelHeight);
    }
  }

  function resizeCanvas(force = false) {
    if (!force && window.innerWidth === lastViewportWidthForCanvas && panelWidth > 0) {
      return;
    }
    lastViewportWidthForCanvas = window.innerWidth;
    const rect = contactPanel.getBoundingClientRect();
    cachedPanelRect = rect;
    const nextW = Math.round(rect.width);
    const nextH = Math.round(rect.height);
    if (nextW === panelWidth && nextH === panelHeight) return;

    // Uncap DPR on desktop for crisp Retina/4K ripples; keep capped at 1.5 on mobile/touch
    const dpr = isDesktopRich
      ? window.devicePixelRatio || 1
      : Math.min(window.devicePixelRatio || 1, 1.5);
    panelWidth = nextW;
    panelHeight = nextH;
    contactRippleCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    contactRippleCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resizeCanvas(true);
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => resizeCanvas(false)).observe(contactPanel);
  } else {
    window.addEventListener("resize", () => {
      if (window.innerWidth === lastViewportWidthForCanvas) return;
      resizeCanvas(true);
    });
  }

  // Stop canvas rAF immediately if user scrolls Contact off-screen
  if ("IntersectionObserver" in window) {
    const contactObserver = new IntersectionObserver(
      (entries) => {
        isContactInView = entries[0]?.isIntersecting ?? true;
        if (!isContactInView) {
          stopRippleLoop();
        }
      },
      { threshold: 0.01 }
    );
    contactObserver.observe(contactPanel);
  }

  function getPanelRect() {
    if (!cachedPanelRect) cachedPanelRect = contactPanel.getBoundingClientRect();
    return cachedPanelRect;
  }

  function updatePanelPointerGlow(clientX, clientY, visible) {
    const rect = getPanelRect();
    const px = ((clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const py = ((clientY - rect.top) / Math.max(rect.height, 1)) * 100;
    contactPanel.style.setProperty("--pointer-x", `${px.toFixed(2)}%`);
    contactPanel.style.setProperty("--pointer-y", `${py.toFixed(2)}%`);
    contactPanel.style.setProperty("--contact-glow-opacity", visible ? "1" : "0");
  }

  function drawFrame(now) {
    ctx.clearRect(0, 0, panelWidth, panelHeight);

    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const ripple = ripples[i];
      const elapsed = now - ripple.startTime;
      const progress = elapsed / CONTACT_RIPPLE_DURATION_MS;

      if (progress >= 1) {
        ripples.splice(i, 1);
        continue;
      }

      // Smooth ease-out expansion with calm water-like deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const radius = 10 + eased * ripple.maxRadius;

      // Soft ramp-in followed by gentle long decay
      const fade =
        Math.min(progress / 0.12, 1) * Math.pow(1 - progress, 1.35) * CONTACT_RIPPLE_INTENSITY;

      if (fade <= 0.002) continue;

      // Soft inner refraction glow
      const glow = ctx.createRadialGradient(
        ripple.x,
        ripple.y,
        Math.max(0, radius * 0.55),
        ripple.x,
        ripple.y,
        radius
      );
      glow.addColorStop(0, "rgba(180, 220, 255, 0)");
      glow.addColorStop(0.75, `rgba(180, 220, 255, ${(fade * 0.18).toFixed(4)})`);
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Delicate translucent glass ring
      ctx.strokeStyle = `rgba(225, 240, 255, ${(fade * 0.62).toFixed(4)})`;
      ctx.lineWidth = Math.max(0.8, 1.7 - progress * 0.9);
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle upper-left specular highlight arc
      ctx.strokeStyle = `rgba(255, 255, 255, ${(fade * 0.95).toFixed(4)})`;
      ctx.lineWidth = Math.max(0.7, 1.4 - progress * 0.7);
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, radius, -Math.PI * 0.85, -Math.PI * 0.18);
      ctx.stroke();
    }

    // Automatically stop the animation loop when zero ripples remain (0% idle CPU)
    if (ripples.length > 0) {
      rafId = requestAnimationFrame(drawFrame);
    } else {
      ctx.clearRect(0, 0, panelWidth, panelHeight);
      rafId = null;
    }
  }

  function spawnRipple(clientX, clientY, boost = 1) {
    if (reducedMotionQuery.matches || !isContactInView) return;

    const rect = getPanelRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    if (ripples.length >= CONTACT_RIPPLE_MAX) {
      ripples.shift();
    }

    const baseRadius = Math.min(Math.max(rect.width * 0.34, 150), 260);
    ripples.push({
      x,
      y,
      startTime: performance.now(),
      maxRadius: baseRadius * boost,
    });

    if (rafId === null) {
      rafId = requestAnimationFrame(drawFrame);
    }
  }

  contactPanel.addEventListener("pointerenter", (event) => {
    cachedPanelRect = contactPanel.getBoundingClientRect();
    updatePanelPointerGlow(event.clientX, event.clientY, true);
    lastSpawnX = event.clientX - cachedPanelRect.left;
    lastSpawnY = event.clientY - cachedPanelRect.top;
    if (event.pointerType !== "touch") {
      spawnRipple(event.clientX, event.clientY, 0.95);
    }
  });

  contactPanel.addEventListener(
    "pointermove",
    (event) => {
      updatePanelPointerGlow(event.clientX, event.clientY, true);
      if (reducedMotionQuery.matches || !isContactInView) return;

      const rect = getPanelRect();
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const movedDist = Math.hypot(localX - lastSpawnX, localY - lastSpawnY);

      // Distance-throttled waves prevent noisy spam when moving quickly
      if (movedDist >= CONTACT_RIPPLE_STEP_PX) {
        lastSpawnX = localX;
        lastSpawnY = localY;
        spawnRipple(event.clientX, event.clientY, 0.85);
      }
    },
    { passive: true }
  );

  contactPanel.addEventListener("pointerdown", (event) => {
    cachedPanelRect = contactPanel.getBoundingClientRect();
    updatePanelPointerGlow(event.clientX, event.clientY, true);
    spawnRipple(event.clientX, event.clientY, 1.12);
  });

  contactPanel.addEventListener("pointerleave", () => {
    cachedPanelRect = null;
    contactPanel.style.setProperty("--contact-glow-opacity", "0");
    lastSpawnX = -999;
    lastSpawnY = -999;
  });
}

function initContactTabs() {
  const tabs = document.querySelectorAll(".contact-pill-tab");
  if (tabs.length === 0) return;

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  tabs.forEach((tab) => {
    let isPressed = false;
    let cachedTabRect = null;

    function updateSurfaceSheen(clientX, clientY) {
      const rect = cachedTabRect || (cachedTabRect = tab.getBoundingClientRect());
      const px = ((clientX - rect.left) / Math.max(rect.width, 1)) * 100;
      const py = ((clientY - rect.top) / Math.max(rect.height, 1)) * 100;
      tab.style.setProperty("--pointer-x", `${Math.max(-20, Math.min(120, px))}%`);
      tab.style.setProperty("--pointer-y", `${Math.max(-20, Math.min(120, py))}%`);

      if (isPressed && !reducedMotionQuery.matches) {
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const driftX = Math.max(-6, Math.min(6, (clientX - centerX) * 0.16));
        const driftY = Math.max(-4, Math.min(4, (clientY - centerY) * 0.16));
        tab.style.setProperty("--tab-tx", `${driftX.toFixed(2)}px`);
        tab.style.setProperty("--tab-ty", `${driftY.toFixed(2)}px`);
      }
    }

    function resetPress() {
      if (!isPressed) return;
      isPressed = false;
      tab.classList.remove("is-pressed");
      tab.style.setProperty("--tab-tx", "0px");
      tab.style.setProperty("--tab-ty", "0px");
    }

    tab.addEventListener(
      "pointerenter",
      () => {
        cachedTabRect = tab.getBoundingClientRect();
      },
      { passive: true }
    );

    tab.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      cachedTabRect = tab.getBoundingClientRect();
      isPressed = true;
      tab.classList.add("is-pressed");
      updateSurfaceSheen(event.clientX, event.clientY);

      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(8);
      }
    });

    tab.addEventListener(
      "pointermove",
      (event) => {
        updateSurfaceSheen(event.clientX, event.clientY);
      },
      { passive: true }
    );

    tab.addEventListener("pointerup", resetPress);
    tab.addEventListener("pointercancel", resetPress);
    tab.addEventListener("pointerleave", () => {
      cachedTabRect = null;
      resetPress();
    });
  });
}

function initHeroExploreBtn() {
  if (!heroExploreBtn) return;

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let isPressed = false;
  let touchGlowTimer = null;
  let cachedBtnRect = null;

  function updateSurfacePhysics(clientX, clientY) {
    const rect = cachedBtnRect || (cachedBtnRect = heroExploreBtn.getBoundingClientRect());
    const px = ((clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const py = ((clientY - rect.top) / Math.max(rect.height, 1)) * 100;
    heroExploreBtn.style.setProperty("--pointer-x", `${Math.max(-20, Math.min(120, px))}%`);
    heroExploreBtn.style.setProperty("--pointer-y", `${Math.max(-20, Math.min(120, py))}%`);

    if (isPressed && !reducedMotionQuery.matches) {
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const driftX = Math.max(-6, Math.min(6, (clientX - centerX) * 0.16));
      const driftY = Math.max(-4, Math.min(4, (clientY - centerY) * 0.16));
      heroExploreBtn.style.setProperty("--btn-tx", `${driftX.toFixed(2)}px`);
      heroExploreBtn.style.setProperty("--btn-ty", `${driftY.toFixed(2)}px`);
    }
  }

  function resetPress() {
    if (!isPressed) return;
    isPressed = false;
    heroExploreBtn.classList.remove("is-pressed");
    heroExploreBtn.style.setProperty("--btn-tx", "0px");
    heroExploreBtn.style.setProperty("--btn-ty", "0px");
  }

  heroExploreBtn.addEventListener(
    "pointerenter",
    (event) => {
      cachedBtnRect = heroExploreBtn.getBoundingClientRect();
      updateSurfacePhysics(event.clientX, event.clientY);
    },
    { passive: true }
  );

  heroExploreBtn.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    clearTimeout(touchGlowTimer);
    cachedBtnRect = heroExploreBtn.getBoundingClientRect();
    isPressed = true;
    heroExploreBtn.classList.add("is-pressed");
    updateSurfacePhysics(event.clientX, event.clientY);

    if (event.pointerType !== "mouse" && typeof navigator.vibrate === "function") {
      navigator.vibrate(8);
    }
  });

  heroExploreBtn.addEventListener(
    "pointermove",
    (event) => {
      updateSurfacePhysics(event.clientX, event.clientY);
    },
    { passive: true }
  );

  heroExploreBtn.addEventListener("pointerup", (event) => {
    const wasTouch = event.pointerType !== "mouse";
    resetPress();

    // Let touch taps pulse the white edge glow cleanly before calm fade-out
    if (wasTouch) {
      clearTimeout(touchGlowTimer);
      heroExploreBtn.classList.add("is-touch-glow");
      touchGlowTimer = setTimeout(() => {
        heroExploreBtn.classList.remove("is-touch-glow");
      }, 240);
    }
  });

  heroExploreBtn.addEventListener("pointercancel", resetPress);
  heroExploreBtn.addEventListener("pointerleave", () => {
    cachedBtnRect = null;
    resetPress();
  });

  heroExploreBtn.addEventListener("click", (event) => {
    const targetSection = document.getElementById("gallery");
    if (!targetSection) return;
    event.preventDefault();
    targetSection.scrollIntoView({
      behavior: reducedMotionQuery.matches ? "auto" : "smooth",
    });
  });
}

let lastViewportWidth = window.innerWidth;

function syncAllDroplets() {
  navPill?.syncLayout();
  filterPill?.syncLayout();
  const nextColCount = getMasonryColumnCount();
  if (nextColCount !== activeMasonryColCount && visiblePhotos.length > 0) {
    layoutVisiblePhotosInMasonry();
    refreshTouchScrollFocus?.();
  }
  refreshHeroAmbientCache?.();
  refreshNavSectionCache?.();
}

const isDebugOverlayEnabled =
  new URLSearchParams(window.location.search).get("debug") === "1";

function initDebugOverlay() {
  if (!isDebugOverlayEnabled) return;

  const panel = document.createElement("aside");
  panel.className = "debug-overlay";
  panel.setAttribute("aria-label", "Mobile performance debug overlay");

  const stats = document.createElement("div");
  stats.className = "debug-overlay-stats";

  const fpsLine = document.createElement("div");
  fpsLine.textContent = "FPS: --";

  const imgLine = document.createElement("div");
  imgLine.textContent = "img: loading...";

  stats.append(fpsLine, imgLine);

  const btnsWrap = document.createElement("div");
  btnsWrap.className = "debug-overlay-btns";

  const toggles = [
    { label: "Glass Blur", cls: "debug-no-blur" },
    { label: "BG Layers", cls: "debug-no-bg" },
    { label: "Glow & Rim", cls: "debug-no-glow" },
    { label: "Scroll JS", cls: "debug-no-scroll-js" },
    { label: "Clip & Radius", cls: "debug-no-clip" },
  ];

  toggles.forEach(({ label, cls }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "debug-toggle-btn";
    btn.textContent = label;
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => {
      const off = document.documentElement.classList.toggle(cls);
      btn.classList.toggle("is-disabled", off);
      btn.setAttribute("aria-pressed", String(off));
      if (cls === "debug-no-glow" && off) {
        clearAllAmbientLighting();
      }
    });
    btnsWrap.appendChild(btn);
  });

  panel.append(stats, btnsWrap);
  document.body.appendChild(panel);

  let frameCount = 0;
  let lastSampleTime = performance.now();
  let capturedImgKey = "";

  function updateFirstLoadedImage() {
    const imgs = galleryGrid.querySelectorAll(".photo-media img");
    for (let i = 0; i < imgs.length; i += 1) {
      const img = imgs[i];
      if (img.complete && img.naturalWidth > 0) {
        const rawSrc = img.currentSrc || img.src || "";
        const displaySrc = rawSrc.startsWith(window.location.origin)
          ? rawSrc.slice(window.location.origin.length)
          : rawSrc;
        const nextKey = `${displaySrc} (${img.naturalWidth}x${img.naturalHeight})`;
        if (nextKey !== capturedImgKey) {
          capturedImgKey = nextKey;
          imgLine.textContent = `img: ${nextKey}`;
        }
        return;
      }
    }
  }

  function sampleFps(now) {
    frameCount += 1;
    const elapsed = now - lastSampleTime;
    if (elapsed >= 500) {
      const fps = Math.round((frameCount * 1000) / elapsed);
      fpsLine.textContent = `FPS: ${fps}`;
      frameCount = 0;
      lastSampleTime = now;
      updateFirstLoadedImage();
    }
    requestAnimationFrame(sampleFps);
  }

  requestAnimationFrame(sampleFps);
}

let appBootstrapped = false;

function runPostLayoutSync({ restoreHash = false } = {}) {
  syncAllDroplets();

  if (restoreHash && window.location.hash) {
    const target = document.querySelector(window.location.hash);
    if (target) {
      target.scrollIntoView({ behavior: "auto" });
    }
  }

  onScrollHeroAmbient?.(window.scrollY);
  onScrollNavSpy?.(window.scrollY);
  refreshTouchScrollFocus?.();
  refreshMobileOpticalSettle?.();
  refreshMobileProgressThread?.();
}

function bootstrapPortfolio() {
  if (appBootstrapped) return;
  appBootstrapped = true;

  // Cache --ambient-fade-out once at startup (never call getComputedStyle inside scroll/observer callbacks)
  cachedAmbientFadeOutMs = parseCssDurationMs("--ambient-fade-out", 850);

  // Ignore vertical-only resizes caused by mobile browser address bar collapsing/expanding
  window.addEventListener("resize", () => {
    if (window.innerWidth === lastViewportWidth) return;
    lastViewportWidth = window.innerWidth;
    syncAllDroplets();
  });

  window.addEventListener("orientationchange", () => {
    setTimeout(() => {
      lastViewportWidth = window.innerWidth;
      syncAllDroplets();
    }, 120);
  });

  window.addEventListener("load", () => {
    runPostLayoutSync({ restoreHash: false });
  });

  document.getElementById("year").textContent = new Date().getFullYear();

  initHeroSlideshow();
  initHeroAmbientScrollFade();
  initWordmarkSheen();
  initHeroTypewriter();
  initHeroExploreBtn();
  initNavController();
  initContactRipples();
  initContactTabs();
  buildFilterBar();
  renderGallery();
  initTouchScrollFocusAmbient();
  initMobileOpticalSettle();
  initMobileProgressThread();
  initMasterScrollLoop();
  initDebugOverlay();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      runPostLayoutSync({ restoreHash: true });
    });
  } else {
    requestAnimationFrame(() => runPostLayoutSync({ restoreHash: true }));
  }
}

bootstrapPortfolio();
