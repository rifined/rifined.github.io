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
  const plainUrl = () => location.pathname + location.search;
  rows.forEach((row) => {
    row.addEventListener("toggle", () => {
      if (row.open) {
        rows.forEach((r) => { if (r !== row) r.open = false; });
        if (location.hash !== "#" + row.id) history.replaceState(null, "", "#" + row.id);
      } else if (location.hash === "#" + row.id) {
        history.replaceState(null, "", plainUrl());
      }
    });
  });

  const openFromHash = () => {
    const row = rows.find((r) => "#" + r.id === location.hash);
    if (!row) return;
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

  // A click on any image in an open case shows it full screen. Arrows, arrow keys and a swipe
  // walk through the images of the same case, Escape or a click beside the image closes it.
  const zooms = [...document.querySelectorAll(".row .zoom")];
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
      set = [...z.closest(".row").querySelectorAll(".zoom")];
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
