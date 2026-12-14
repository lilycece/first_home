// 이야기 그림책. ?read=winter 또는 [data-read] 버튼으로 연다.
(() => {
  const DATA = window.STORYBOOK;
  if (!DATA) return;

  const root = document.createElement("div");
  root.id = "storybook";
  root.hidden = true;
  root.innerHTML = `
    <button type="button" class="book-close" aria-label="닫기">×</button>
    <div class="book-stage">
      <article class="book-page">
        <button type="button" class="book-nav prev" aria-label="이전 쪽"><span aria-hidden="true">‹</span></button>
        <div class="book-art"></div>
        <button type="button" class="book-nav next" aria-label="다음 쪽"><span aria-hidden="true">›</span></button>
        <div class="book-copy"></div>
        <div class="book-bar">
          <div class="book-dots" role="tablist" aria-label="페이지"></div>
          <p class="book-count" aria-live="polite"></p>
        </div>
        <div class="book-end" hidden>
          <a class="btn" id="bookFind">오늘 밤 하늘에서 찾아봐요</a>
          <button type="button" class="book-share" id="bookShare">공유하기</button>
        </div>
      </article>
    </div>`;
  document.body.appendChild(root);

  const art = root.querySelector(".book-art");
  const copy = root.querySelector(".book-copy");
  const end = root.querySelector(".book-end");
  const dots = root.querySelector(".book-dots");
  const count = root.querySelector(".book-count");
  const prev = root.querySelector(".book-nav.prev");
  const next = root.querySelector(".book-nav.next");

  let story = null;
  let index = 0;
  let pointer = null;
  let turn = 0;
  const preloaded = new Map();

  const fallbackSvg = (id) => {
    const card = document.querySelector(`.story-card[data-season="${id}"]`);
    const svg = card ? card.querySelector(".story-fallback svg, .story-art svg") : null;
    return svg ? svg.cloneNode(true) : null;
  };

  const preload = (src) => {
    if (!src) return null;
    if (preloaded.has(src)) return preloaded.get(src);
    const img = new Image();
    let resolveReady;
    const ready = new Promise((resolve) => { resolveReady = resolve; });
    img.onload = () => resolveReady(img);
    img.onerror = () => resolveReady(null);
    img.src = src;
    const entry = { img, ready };
    preloaded.set(src, entry);
    return entry;
  };

  const showFallback = () => {
    art.replaceChildren();
    const hold = document.createElement("div");
    hold.className = "book-fallback story-art";
    const svg = fallbackSvg(story.id);
    if (svg) hold.appendChild(svg);
    art.append(hold);
  };

  const showPhoto = (src) => {
    let img = art.querySelector(".book-photo");
    art.querySelector(".book-fallback")?.remove();
    if (!img || img.dataset.story !== story.id) {
      art.replaceChildren();
      img = document.createElement("img");
      img.className = "book-photo";
      img.alt = "";
      img.dataset.story = story.id;
      art.append(img);
    }
    if (img.dataset.src === src) return;
    img.dataset.src = src;
    img.hidden = false;
    img.src = src;
  };

  const show = (i) => {
    if (!story) return;
    index = Math.max(0, Math.min(story.pages.length - 1, i));
    const page = story.pages[index];
    const ticket = ++turn;
    const sameStoryPhoto = art.querySelector(".book-photo")?.dataset.story === story.id;
    if (!page.image) {
      showFallback();
    } else {
      const entry = preload(page.image);
      const apply = (loaded) => {
        if (ticket !== turn || !story) return;
        if (loaded && loaded.naturalWidth > 32) showPhoto(page.image);
        else showFallback();
      };
      if (entry.img.complete) apply(entry.img.naturalWidth > 32 ? entry.img : null);
      else if (!sameStoryPhoto) {
        // 다른 이야기의 그림이 남지 않게 비우고, 선 그림은 아직 넣지 않는다.
        art.querySelector(".book-photo")?.remove();
        entry.ready.then(apply);
      } else entry.ready.then(apply);
    }
    copy.replaceChildren(...page.lines.map((line) => {
      const p = document.createElement("p");
      p.textContent = line;
      return p;
    }));
    const last = index === story.pages.length - 1;
    end.hidden = !last;
    prev.hidden = index === 0;
    next.hidden = last;
    count.textContent = `${index + 1} / ${story.pages.length}`;
    root.querySelector("#bookFind").href = `sky.html?find=${encodeURIComponent(story.find)}`;
  const shareBtn = root.querySelector("#bookShare");
  shareBtn.onclick = () => {
    if (typeof sharePlace !== "function") return;
    const url = new URL(`stories.html?read=${encodeURIComponent(story.id)}`, location.href).href;
    sharePlace({ title: "오늘밤 별", text: `${story.title} 그림책`, url });
  };
    dots.querySelectorAll("button").forEach((b, n) => {
      b.classList.toggle("on", n === index);
      b.setAttribute("aria-selected", n === index ? "true" : "false");
    });
  };

  const open = (id, push) => {
    const src = DATA[id];
    if (!src) return;
    story = { id, ...src };
    dots.replaceChildren(...src.pages.map((_, n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", `${n + 1}장`);
      b.addEventListener("click", () => show(n));
      return b;
    }));
    src.pages.forEach((p) => { if (p.image) preload(p.image); });
    root.hidden = false;
    document.body.classList.add("book-open");
    show(0);
    if (push) history.pushState({ read: id }, "", `stories.html?read=${encodeURIComponent(id)}`);
  };

  const close = (fromPop) => {
    root.hidden = true;
    story = null;
    document.body.classList.remove("book-open");
    if (!fromPop && location.search.includes("read=")) history.pushState({}, "", "stories.html" + location.hash);
  };

  root.querySelector(".book-close").addEventListener("click", () => close(false));
  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  document.addEventListener("keydown", (e) => {
    if (root.hidden || !story) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close(false);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      show(index - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      show(index + 1);
    }
  });

  const stage = root.querySelector(".book-stage");
  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button")) return;
    pointer = { x: e.clientX, id: e.pointerId };
  });
  stage.addEventListener("pointerup", (e) => {
    if (!pointer || e.target.closest("a, button")) { pointer = null; return; }
    const dx = e.clientX - pointer.x;
    pointer = null;
    if (dx <= -40) show(index + 1);
    else if (dx >= 40) show(index - 1);
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-read]");
    if (!btn) return;
    e.preventDefault();
    open(btn.dataset.read, true);
  });

  addEventListener("popstate", () => {
    const id = new URLSearchParams(location.search).get("read");
    if (id && DATA[id]) open(id, false);
    else close(true);
  });

  const initial = new URLSearchParams(location.search).get("read");
  if (initial && DATA[initial]) open(initial, false);
})();
