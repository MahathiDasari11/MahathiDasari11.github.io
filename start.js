// Shows the words first, then loads the 3D machine, so a slow connection never holds up the page.
// If the machine cannot load, or the visitor asked their browser to save data, a still picture stands in for it.
{
  const root = document.documentElement;
  const load = (src) => new Promise((done) => {
    const s = document.createElement('script'); s.src = src; s.onload = s.onerror = done; document.body.append(s);
  });
  // Until the machine is there, its button goes straight to the page and the header follows the scroll
  const early = (e) => { const b = e.target.closest('.turn'); if (b) b.closest('.drop').querySelector('.open').scrollIntoView(); };
  const header = () => { if (!root.classList.contains('rolls')) root.classList.toggle('lit', scrollY > innerHeight * .85); };
  document.addEventListener('click', early); addEventListener('scroll', header, { passive: true }); header();
  requestAnimationFrame(() => requestAnimationFrame(async () => {
    if (!(navigator.connection && navigator.connection.saveData)) await load('three.min.js');
    await load('candy.js');
    document.removeEventListener('click', early);
    root.classList.add('shown');                 // the dotted drawings load last, see style.css
  }));
}
