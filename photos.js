/* ==========================================================================
   PHOTO GALLERY DATA (photos.js)
   ==========================================================================
   To add, remove, or edit photos in your portfolio, ONLY edit this file!
   You do not need to touch index.html or script.js.

   Each photo object supports:
   - src:         Path to the image inside your images/ folder
   - title:       Short title shown on hover and in the lightbox
   - category:    Used automatically to build filter buttons (e.g. "Street", "Portraits", "Landscapes")
   - description: Story or caption shown inside the full-screen lightbox
   - exif:        (Optional) Camera, lens, or technique note shown subtly in the lightbox
   ========================================================================== */

const PHOTOS = [
  {
    src: "images/PM 1.jpg",
    title: "Beauty Amidst Rush",
    category: "Street",
    description:
      "A burst of yellow tarps and evening motion as a motorcyclist threads through a crowded flower market.",
    exif: "Handheld · Natural Market Light",
  },
  {
    src: "images/PM 3.jpg",
    title: "Market Motion",
    category: "Street",
    description:
      "Slowing down the shutter turns a busy market lane into overlapping ribbons of color and movement.",
    exif: "Slow Shutter · Ambient Light",
  },
  {
    src: "images/PM 4.jpg",
    title: "Quiet Pause",
    category: "Street",
    description:
      "A brief stillness at the edge of the market, catching soft side-light on a quiet afternoon.",
    exif: "Candid Street · Natural Light",
  },
  {
    src: "images/LE Portrait.jpg",
    title: "Double Exposure Profile",
    category: "Portraits",
    description:
      "A warm long-exposure portrait study blending two moments of stillness and movement into a single frame.",
    exif: "Long Exposure · Low Light",
  },
  {
    src: "images/LE Portrait 2.jpg",
    title: "Afterglow Portrait",
    category: "Portraits",
    description:
      "Soft directional light and subtle camera movement create an atmospheric portrait study.",
    exif: "Long Exposure · Warm Ambient",
  },
  {
    src: "images/cover.jpg",
    title: "Vintage Wheels — Mysore",
    category: "Street",
    description:
      "Layered reflections and warm highlights surrounding a classic car study at Payana, Mysore.",
    exif: "Payana, Mysore · Long Exposure",
  },
  {
    src: "images/cars.jpg",
    title: "Impala Light Trails",
    category: "Street",
    description:
      "A two-frame study pairing glowing light streaks across chrome with the classic rear silhouette of a Chevrolet Impala.",
    exif: "Diptych · Light Trail Study",
  },
  {
    src: "images/cars4.jpg",
    title: "Classic Cockpit & Headlamps",
    category: "Street",
    description:
      "Muted cool-toned study contrasting sweeping headlamp light trails with a vintage interior steering wheel.",
    exif: "Diptych · Monochrome Teal",
  },
  {
    src: "images/cars6.jpg",
    title: "Jaguar in Motion",
    category: "Street",
    description:
      "Three perspectives of classic British curves, metallic hood detail, and kinetic light streaks.",
    exif: "Triptych · Long Exposure",
  },
  {
    src: "images/Untitled-2.jpg",
    title: "Crimson Studies",
    category: "Street",
    description:
      "Two crimson-tinted frames exploring speed, reflection, and dramatic museum lighting.",
    exif: "Diptych · Crimson Grade",
  },
];
