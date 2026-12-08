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

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
}
