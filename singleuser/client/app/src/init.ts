// The page stays white until Mantine has resolved its colors, as in studio: index.html's body keeps
// its init class until 200 ms after the page has loaded. A module, since the CSP allows no inline
// script.
document.addEventListener('readystatechange', () => {
  if (document.readyState === 'complete') {
    setTimeout(() => document.body.classList.remove('init'), 200);
  }
});
