/* =========================================
   GALLERY TAB SWITCHER
   ========================================= */
const galleryTabs  = document.querySelectorAll('.gallery-tab');
const galleryGrids = document.querySelectorAll('.gallery-grid');

galleryTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    galleryTabs.forEach(t => t.classList.remove('is-active'));
    tab.classList.add('is-active');

    const target = tab.dataset.tab;
    galleryGrids.forEach(grid => {
      grid.classList.toggle('is-hidden', grid.id !== `gallery-${target}`);
    });
  });
});
