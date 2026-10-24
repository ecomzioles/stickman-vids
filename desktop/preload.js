// Adds a little room for the Mac window buttons above the dashboard header. Nothing else is exposed to the page.
window.addEventListener('DOMContentLoaded', () => {
  const s = document.createElement('style');
  s.textContent = '.top-row{padding-top:22px!important}.top{-webkit-app-region:drag}.top a,.top button,.top input,.nav{-webkit-app-region:no-drag}';
  document.head.appendChild(s);
});
