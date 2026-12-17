/* ==========================================================================
   GALLERY & LIGHTBOX CONTROLLER (script.js)
   ==========================================================================
   Reads the PHOTOS array from photos.js and automatically handles:
   1. Generating category filter buttons
   2. Rendering the responsive CSS Grid of photo cards
   3. Opening/closing the lightbox with title, description & EXIF info
   4. Keyboard navigation (Left/Right/Escape) AND mobile touch swipe gestures
   ========================================================================== */

// Grab references to HTML elements we need to update
const filterBar = document.getElementById("filter-bar");
const galleryGrid = document.getElementById("gallery-grid");
const galleryCount = document.getElementById("gallery-count");

const lightbox = document.getElementById("lightbox");
const lightboxContent = document.getElementById("lightbox-content");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCategory = document.getElementById("lightbox-category");
const lightboxCounter = document.getElementById("lightbox-counter");
const lightboxTitle = document.getElementById("lightbox-title");
const lightboxDescription = document.getElementById("lightbox-description");
const lightboxExif = document.getElementById("lightbox-exif");
const lightboxCloseBtn = document.getElementById("lightbox-close");
const lightboxPrevBtn = document.getElementById("lightbox-prev");
const lightboxNextBtn = document.getElementById("lightbox-next");

// Keep track of the currently filtered photos and active lightbox index
const photoList = typeof PHOTOS !== "undefined" && Array.isArray(PHOTOS) ? PHOTOS : [];
let activeCategory = "All";
let visiblePhotos = [...photoList];
let currentIndex = 0;

/* ==========================================================================
   1. SVG PLACEHOLDER FALLBACK
   If a photo path in photos.js is missing or broken, display a clean
   placeholder graphic instead of a browser broken-image icon.
   ========================================================================== */
function createFallbackSvg(title, category) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
      <rect width="600" height="750" fill="#15181d"/>
      <rect x="28" y="28" width="544" height="694" fill="none" stroke="#8ab4a8" stroke-opacity="0.35" stroke-dasharray="8 8"/>
      <text x="300" y="365" fill="#f2f4f7" font-family="sans-serif" font-size="22" font-weight="600" text-anchor="middle">${title}</text>
      <text x="300" y="400" fill="#8ab4a8" font-family="sans-serif" font-size="13" letter-spacing="3" text-anchor="middle">${category.toUpperCase()}</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

// Safely encode spaces in local paths (e.g. "images/PM 1.jpg" -> "images/PM%201.jpg")
function safeImagePath(src, title, category) {
  if (!src) return createFallbackSvg(title, category);
  return encodeURI(src);
}

/* ==========================================================================
   2. DYNAMIC CATEGORY FILTER BUTTONS
   Scans PHOTOS in photos.js and builds ["All", ...uniqueCategories].
   Adding a new category in photos.js automatically creates its button here!
   ========================================================================== */
function buildFilterButtons() {
  const uniqueCategories = ["All", ...new Set(photoList.map((photo) => photo.category))];
  filterBar.innerHTML = "";

  uniqueCategories.forEach((category) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-btn" + (category === activeCategory ? " active" : "");
    btn.textContent = category;
    btn.setAttribute("aria-pressed", String(category === activeCategory));

    btn.addEventListener("click", () => {
      activeCategory = category;
      updateActiveButton();
      renderGallery();
    });

    filterBar.appendChild(btn);
  });
}

function updateActiveButton() {
  filterBar.querySelectorAll(".filter-btn").forEach((btn) => {
    const isActive = btn.textContent === activeCategory;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });
}

/* ==========================================================================
   3. RENDER PHOTO GALLERY GRID
   ========================================================================== */
function renderGallery() {
  visiblePhotos =
    activeCategory === "All"
      ? photoList
      : photoList.filter((photo) => photo.category === activeCategory);

  galleryCount.textContent = `${visiblePhotos.length} ${
    visiblePhotos.length === 1 ? "photograph" : "photographs"
  }`;

  galleryGrid.innerHTML = "";

  if (visiblePhotos.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = `
      <p>No photos found. Add entries to the <code>PHOTOS</code> array in <code>photos.js</code>.</p>
    `;
    galleryGrid.appendChild(empty);
    return;
  }

  visiblePhotos.forEach((photo, index) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "photo-card";
    card.setAttribute("aria-label", `View ${photo.title}`);

    // Small staggered entrance delay (capped so large galleries stay snappy)
    card.style.setProperty("--delay", `${Math.min(index * 45, 360)}ms`);

    const img = document.createElement("img");
    img.src = safeImagePath(photo.src, photo.title, photo.category);
    img.alt = photo.description || photo.title;
    img.loading = "lazy";
    img.addEventListener("error", () => {
      img.src = createFallbackSvg(photo.title, photo.category);
    });

    const overlay = document.createElement("div");
    overlay.className = "photo-overlay";

    const titleEl = document.createElement("p");
    titleEl.className = "photo-title";
    titleEl.textContent = photo.title;

    const catEl = document.createElement("p");
    catEl.className = "photo-category";
    catEl.textContent = photo.category;

    overlay.append(titleEl, catEl);
    card.append(img, overlay);

    card.addEventListener("click", () => openLightbox(index));
    galleryGrid.appendChild(card);
  });
}

/* ==========================================================================
   4. FULL-SCREEN LIGHTBOX (Title, Description, Keyboard & Touch Swipe)
   ========================================================================== */
function updateLightboxContent() {
  const photo = visiblePhotos[currentIndex];
  if (!photo) return;

  lightboxImg.src = safeImagePath(photo.src, photo.title, photo.category);
  lightboxImg.alt = photo.description || photo.title;
  lightboxImg.onerror = () => {
    lightboxImg.src = createFallbackSvg(photo.title, photo.category);
  };

  lightboxCategory.textContent = photo.category;
  lightboxCounter.textContent = `${currentIndex + 1} / ${visiblePhotos.length}`;
  lightboxTitle.textContent = photo.title;
  lightboxDescription.textContent = photo.description || "";

  // Show optional EXIF / technique note only if provided in photos.js
  if (photo.exif) {
    lightboxExif.textContent = photo.exif;
    lightboxExif.hidden = false;
  } else {
    lightboxExif.hidden = true;
  }

  const hasMultiple = visiblePhotos.length > 1;
  lightboxPrevBtn.hidden = !hasMultiple;
  lightboxNextBtn.hidden = !hasMultiple;
}

function openLightbox(index) {
  currentIndex = index;
  updateLightboxContent();
  lightbox.classList.add("open");
  lightbox.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  lightboxCloseBtn.focus();
}

function closeLightbox() {
  lightbox.classList.remove("open");
  lightbox.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function stepPhoto(delta) {
  if (visiblePhotos.length <= 1) return;
  const total = visiblePhotos.length;
  currentIndex = (currentIndex + delta + total) % total;
  updateLightboxContent();
}

// Button & backdrop click listeners
lightboxCloseBtn.addEventListener("click", closeLightbox);
lightboxPrevBtn.addEventListener("click", () => stepPhoto(-1));
lightboxNextBtn.addEventListener("click", () => stepPhoto(1));

lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) {
    closeLightbox();
  }
});

// Desktop keyboard navigation (Escape, Left Arrow, Right Arrow)
document.addEventListener("keydown", (event) => {
  if (!lightbox.classList.contains("open")) return;

  if (event.key === "Escape") closeLightbox();
  if (event.key === "ArrowLeft") stepPhoto(-1);
  if (event.key === "ArrowRight") stepPhoto(1);
});

// Mobile touchscreen swipe gestures (Left swipe = next, Right swipe = previous)
let touchStartX = 0;
let touchStartY = 0;

lightboxContent.addEventListener(
  "touchstart",
  (event) => {
    // Ignore multi-finger pinch-zoom gestures
    if (event.touches.length !== 1) return;
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  },
  { passive: true }
);

lightboxContent.addEventListener(
  "touchend",
  (event) => {
    if (!lightbox.classList.contains("open") || event.changedTouches.length !== 1) return;

    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;

    // Trigger only if horizontal swipe distance > 45px and clearly more horizontal than vertical
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        stepPhoto(1); // Swiped left -> next photo
      } else {
        stepPhoto(-1); // Swiped right -> previous photo
      }
    }
  },
  { passive: true }
);

/* ==========================================================================
   5. INITIALIZE ON PAGE LOAD
   ========================================================================== */
document.getElementById("year").textContent = new Date().getFullYear();
buildFilterButtons();
renderGallery();
