// Top bar turns solid once the landing has scrolled away.
// Only one project in Selected work is open at a time.
{
  const bar = document.getElementById("bar");
  const landing = document.querySelector(".landing");
  if (bar && landing) {
    new IntersectionObserver(([e]) => bar.classList.toggle("solid", !e.isIntersecting), { rootMargin: "-48px 0px 0px 0px" }).observe(landing);
  }
  const rows = document.querySelectorAll(".work .row");
  rows.forEach((row) => {
    row.addEventListener("toggle", () => {
      if (row.open) rows.forEach((r) => { if (r !== row) r.open = false; });
    });
  });
}
