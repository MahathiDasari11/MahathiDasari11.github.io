// Look closer: pictures in the projects and the art section open larger.
// A picture can name a bigger file in data-full; otherwise the same file is shown.
{
  const box = document.createElement('dialog');
  box.className = 'zoom';
  box.innerHTML = '<button class="button" type="button">Close</button><img alt=""><p></p>';
  document.body.append(box);
  const [close, big, words] = box.children;
  close.addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });

  // The page behind stays where it was; two fingers can still zoom the picture.
  box.addEventListener('wheel', (e) => { if (!e.ctrlKey) e.preventDefault(); }, { passive: false });
  box.addEventListener('touchmove', (e) => { if (e.touches.length === 1) e.preventDefault(); }, { passive: false });

  for (const img of document.querySelectorAll('.wall img, .screens img, #baremax figure img, #detector figure img')) {
    const caption = img.parentElement.querySelector('figcaption');
    const open = document.createElement('button');
    open.type = 'button'; open.className = 'look';
    img.before(open); open.append(img);
    open.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>');
    open.setAttribute('aria-label', `See larger: ${img.alt}`);
    open.addEventListener('click', () => {
      big.src = img.dataset.full || img.getAttribute('src'); big.alt = img.alt;
      words.textContent = caption ? caption.innerText.trim().replace(/\s*\n\s*/g, ': ') : '';
      box.showModal();
    });
  }
}
