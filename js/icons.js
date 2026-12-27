// Inline SVG icons (24px grid, stroke follows currentColor). In HTML, write
// <span data-icon="mic"></span> and it is swapped for the SVG on load.

const Icons = (() => {
  const svg = (body) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

  return {
    mic: svg(
      '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><path d="M12 18v4"/>'
    ),
    volume: svg(
      '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>'
    ),
    volumeOff: svg('<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    bag: svg(
      '<path d="M6 7h12l1 13H5L6 7Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>'
    ),
    close: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: svg(
      '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>'
    ),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    arrowRight: svg('<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'),
    minus: svg('<path d="M5 12h14"/>'),
    plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
    logout: svg(
      '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'
    ),
    receipt: svg(
      '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z"/><path d="M9 8h6"/><path d="M9 12h6"/>'
    ),
  };
})();

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-icon]").forEach((placeholder) => {
    placeholder.outerHTML = Icons[placeholder.dataset.icon] ?? "";
  });
});
