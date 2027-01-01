// Top bar turns solid once the landing has scrolled away.
// Only one project in Selected work is open at a time, and the open one is kept in the address
// (rifined.github.io/#vist), so a link can point straight at a project.
{
  const bar = document.getElementById("bar");
  const landing = document.querySelector(".landing");
  if (bar && landing) {
    new IntersectionObserver(([e]) => bar.classList.toggle("solid", !e.isIntersecting), { rootMargin: "-48px 0px 0px 0px" }).observe(landing);
  }

  const rows = [...document.querySelectorAll(".work .row[id]")];
  const home = document.title; // an open case shows its own name in the tab
  const plainUrl = () => location.pathname + location.search;
  // Closing a long case above the clicked one makes the page shorter, so the clicked title would
  // fly off the screen. The others close at once, and the page scrolls by the same amount:
  // the title stays exactly where it was clicked.
  // Safari on iPhone scrolls in a separate process and can put the old position back a moment
  // later, so the title is watched for half a second. Any touch, wheel or key ends the watch.
  let watch = 0;
  const letGo = () => { watch = 0; };
  ["pointerdown", "touchstart", "wheel", "keydown", "hashchange"].forEach((e) => addEventListener(e, letGo, { passive: true, capture: true }));
  const hold = (head, top) => {
    const me = watch = performance.now();
    const step = () => {
      if (watch !== me) return;
      const off = head.getBoundingClientRect().top - top;
      if (Math.abs(off) > 1.5) scrollBy({ top: off, behavior: "instant" });
      if (performance.now() - me < 500) requestAnimationFrame(step); else watch = 0;
    };
    step();
  };
  const closeOthers = (row, stay = true) => {
    const others = rows.filter((r) => r !== row && r.open);
    if (!others.length) return;
    const head = row.querySelector("summary");
    const before = head.getBoundingClientRect().top;
    others.forEach((r) => { r.classList.add("snap"); r.open = false; });
    if (stay) hold(head, before);
    requestAnimationFrame(() => requestAnimationFrame(() => others.forEach((r) => r.classList.remove("snap"))));
  };
  rows.forEach((row) => {
    row.querySelector("summary").addEventListener("click", () => { if (!row.open) closeOthers(row); });
    row.addEventListener("toggle", () => {
      if (row.open) {
        closeOthers(row);
        if (location.hash !== "#" + row.id) history.replaceState(null, "", "#" + row.id);
        document.title = "AB | " + row.querySelector(".t").textContent;
      } else if (location.hash === "#" + row.id) {
        history.replaceState(null, "", plainUrl());
        document.title = home;
      }
    });
  });

  const openFromHash = () => {
    const row = rows.find((r) => "#" + r.id === location.hash);
    if (!row) return;
    closeOthers(row, false);
    row.open = true;
    row.scrollIntoView({ block: "start" });
  };
  openFromHash();
  addEventListener("hashchange", openFromHash);

  // Silent looping clips play only while they are on screen. The round button pauses them;
  // with "reduce motion" on they wait for a click.
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelectorAll(".film").forEach((film) => {
    const video = film.querySelector("video");
    const button = film.querySelector(".pp");
    let wanted = !still;
    let seen = false;
    const sync = () => {
      if (wanted && seen) video.play().catch(() => {}); else video.pause();
      button.classList.toggle("paused", !wanted);
      button.setAttribute("aria-label", wanted ? "Pause video" : "Play video");
    };
    button.addEventListener("click", () => { wanted = !wanted; sync(); });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }, { threshold: 0.25 }).observe(film);
    sync();
  });

  // The square clips of the side projects sit inside a link, so they have no button:
  // they play on screen, and with "reduce motion" on they stay pictures.
  if (!still) {
    const tiles = new IntersectionObserver((list) => list.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) target.play().catch(() => {}); else target.pause();
    }), { threshold: 0.25 });
    document.querySelectorAll(".tile video").forEach((v) => tiles.observe(v));
  }

  // A click on any image in an open case shows it full screen. Arrows, arrow keys and a swipe
  // walk through the images of the same case, Escape or a click beside the image closes it.
  const zooms = [...document.querySelectorAll(".row .zoom, .case .zoom")];
  if (zooms.length && window.HTMLDialogElement) {
    const view = document.createElement("dialog");
    view.className = "view";
    view.setAttribute("aria-label", "Image");
    view.tabIndex = -1;
    view.innerHTML = '<div class="stage"></div><p aria-live="polite"></p><button type="button" class="prev" aria-label="Previous image"></button><button type="button" class="next" aria-label="Next image"></button><button type="button" class="shut" aria-label="Close"></button>';
    document.body.append(view);
    const stage = view.querySelector(".stage");
    const note = view.querySelector("p");
    let set = [];
    let at = 0;
    const show = (i) => {
      at = (i + set.length) % set.length;
      const from = set[at].querySelector("img, video");
      const copy = from.cloneNode();
      if (copy.tagName === "VIDEO") { copy.controls = true; copy.autoplay = !still; copy.preload = "auto"; } else copy.loading = "eager";
      stage.replaceChildren(copy);
      note.textContent = from.alt || from.getAttribute("aria-label") || "";
    };
    zooms.forEach((z) => z.addEventListener("click", () => {
      set = [...z.closest(".row, .case").querySelectorAll(".zoom")];
      show(set.indexOf(z));
      view.showModal();
      view.focus();
    }));
    view.querySelector(".prev").addEventListener("click", () => show(at - 1));
    view.querySelector(".next").addEventListener("click", () => show(at + 1));
    view.querySelector(".shut").addEventListener("click", () => view.close());
    stage.addEventListener("click", (e) => { if (e.target === stage) view.close(); });
    view.addEventListener("keydown", (e) => {
      if (e.target.tagName === "VIDEO") return;
      if (e.key === "ArrowLeft") show(at - 1);
      if (e.key === "ArrowRight") show(at + 1);
    });
    view.addEventListener("close", () => { stage.replaceChildren(); set[at]?.focus({ preventScroll: true }); });
    let x0 = null;
    stage.addEventListener("touchstart", (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    stage.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
    });
  }

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
}
