const select = selector => document.querySelector(selector);
const selectAll = selector => [...document.querySelectorAll(selector)];
const menu = select('.menu-toggle');
const nav = select('#main-nav');

// One moving underline, with the original CSS underline as a no-JS fallback.
function updateNavIndicator() {
  if (typeof nav.getBoundingClientRect !== 'function') return;
  const active = nav.querySelector('a.active');
  if (!active || !nav.getClientRects().length) return;
  nav.style.setProperty('--nav-x', `${active.offsetLeft}px`);
  nav.style.setProperty('--nav-y', `${active.offsetTop + active.offsetHeight - 7}px`);
  nav.style.setProperty('--nav-width', `${active.offsetWidth}px`);
  nav.classList.add('has-indicator');
}

function closeMenu() {
  menu.setAttribute('aria-expanded', 'false');
  nav.classList.remove('is-open');
  menu.querySelector('span').textContent = '+';
  const header = nav.closest?.('.site-header');
  if (header) document.documentElement.style.setProperty('--header-offset', (header.getBoundingClientRect().height + 24) + 'px');
}
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open));
  nav.classList.toggle('is-open', open);
  updateNavIndicator();
});
nav.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});
window.matchMedia('(min-width: 901px)').addEventListener('change', event => {
  if (event.matches) closeMenu();
});
// Collapse the mobile index only after its controls are working.
document.documentElement.classList.add('js');
updateNavIndicator();
if ('ResizeObserver' in window) {
  new ResizeObserver(updateNavIndicator).observe(nav);
}

const form = select('#contact-form');
const status = select('#contact-status');
// Keep native form submission so FormSubmit can verify visitors and show its result.
form.addEventListener('submit', event => {
  for (const name of ['name', 'email', 'message']) {
    const field = form.elements.namedItem(name);
    field.value = field.value.trim();
  }
  if (!form.reportValidity()) {
    event.preventDefault();
    status.textContent = 'Please add your name, a valid email, and your message.';
    return;
  }
  status.textContent = 'Opening secure verification to send your message?';
});

// Match the section crossing the actual anchor offset, rather than comparing
// intersection ratios (which favors the preceding, shorter section).
function setActiveSection(id) {
  selectAll('#main-nav a').forEach(link => {
    const active = link.getAttribute('href') === '#' + id;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  updateNavIndicator();
}
const navSections = selectAll('main > section');
let navFramePending = false;
function trackActiveSection() {
  navFramePending = false;
  const root = document.documentElement;
  const offset = parseFloat(window.getComputedStyle(root).scrollPaddingTop) || 0;
  let active = navSections[0];
  navSections.forEach(section => {
    if (section.getBoundingClientRect().top <= offset + 2) active = section;
  });
  if (window.scrollY > 0 && Math.ceil(window.scrollY + root.clientHeight) >= root.scrollHeight - 2) active = navSections.at(-1);
  if (active) setActiveSection(active.id);
}
function queueNavTracking() {
  if (navFramePending) return;
  navFramePending = true;
  window.requestAnimationFrame(trackActiveSection);
}
window.addEventListener('scroll', queueNavTracking, { passive:true });
window.addEventListener('resize', queueNavTracking);
window.addEventListener('hashchange', queueNavTracking);
window.addEventListener('load', queueNavTracking);
if ('ResizeObserver' in window) new ResizeObserver(queueNavTracking).observe(document.body);
queueNavTracking();

if ('IntersectionObserver' in window) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!motion.matches) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-revealed');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12 });
    selectAll('[data-reveal]').forEach(element => revealObserver.observe(element));
    motion.addEventListener('change', event => {
      if (event.matches) revealObserver.disconnect();
    });
  }
}
