/* The examples are ordinary links before JavaScript enhances them. */
(() => {
  "use strict";

  const en = document.documentElement.lang === "en";
  const t = (fr, english) => en ? english : fr;
  const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const one = (selector, parent = document) => parent.querySelector(selector);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const demo = one(".try-style");
  const colours = one(".palette div");
  const groups = all("[data-group]");
  const cards = new Map(all(".library .look").map(card => [card.dataset.id, card]));
  const viewer = one(".viewer");
  const collection = one(".collection");
  const hero = one(".preview");
  const storageKey = "deco-render:likes";
  const status = one(".status");
  const feedback = one(".feedback");
  const viewerSave = one(".save", viewer);
  const slider = one(".comparison", viewer);
  const heroSlider = one(".comparison", hero);
  let current, sequence, notificationTimer, revealTimer;

  function notify(message) {
    if (viewer.open) {
      feedback.textContent = message;
      return;
    }
    status.textContent = message;
    clearTimeout(notificationTimer);
    notificationTimer = setTimeout(() => { status.textContent = ""; }, 2600);
  }

  function updateSplit(stage, value) {
    const input = one("input", stage);
    input.value = value;
    const before = input.valueAsNumber;
    stage.style.setProperty("--split", before + "%");
    one(".before",stage).hidden = before < 22;
    one(".after",stage).hidden = before > 78;
    input.setAttribute("aria-valuetext", t(
      before + " % avant, " + (100 - before) + " % après",
      before + "% before, " + (100 - before) + "% after"
    ));
  }

  for (const stage of [heroSlider, slider]) {
    const input = one("input", stage);
    updateSplit(stage, input.value);
    input.addEventListener("input", () => {
      stage.classList.remove("glide");
      updateSplit(stage, input.value);
    });
    for (const event of ["pointerdown", "keydown"]) {
      input.addEventListener(event, () => {
        clearTimeout(revealTimer);
        stage.classList.remove("glide");
      });
    }
  }

  function label(card) {
    return one(".open-look span", card).textContent;
  }

  // Decode both sides before swapping, including when the visitor switches very quickly.
  async function display(stage, card) {
    const group = card.closest("[data-group]").dataset;
    const requested = card.dataset.id;
    stage.dataset.request = requested;
    const before = one("[data-avant]",stage);
    const after = one("[data-apres]",stage);
    const pair = [group.before, one(".open-look", card).href];
    stage.setAttribute("aria-busy", "true");
    try {
      await Promise.all(pair.map(src => {
        const photo = new Image();
        photo.src = src;
        return photo.decode();
      }));
    } catch {
      if (stage.dataset.request !== requested) return;
      stage.removeAttribute("aria-busy");
      stage.classList.add("unavailable");
      notify(t("Image indisponible. Réessayez ou choisissez un autre style.", "Image unavailable. Retry or choose a different style."));
      return;
    }
    if (stage.dataset.request !== requested) return;
    stage.classList.remove("unavailable", "glide");
    before.src = pair[0];
    before.alt = group.description;
    after.src = pair[1];
    after.alt = one("img",card).alt;
    updateSplit(stage, stage === slider ? 34 : 44);
    stage.removeAttribute("aria-busy");
    if (!reduced.matches) {
      for (const image of [before,after]) {
        image.animate([{opacity:.5}, {opacity:1}], {duration:260, easing:"ease-out"});
      }
    }
  }

  function selectSpace(key, swap = true) {
    const group = groups.find(node => node.dataset.group === key);
    if (!group) return;
    clearTimeout(revealTimer);
    groups.forEach(node => { node.hidden = node !== group; });
    all("[data-space]").forEach(tab => tab.setAttribute("aria-pressed", String(tab.dataset.space === key)));
    const first = one(".look",group);
    one("figcaption",hero).textContent = group.dataset.name + " · " + label(first);
    if (swap) display(heroSlider, first);
  }
  for (const tab of all("[data-space]")) {
    tab.addEventListener("click", () => selectSpace(tab.dataset.space));
  }
  selectSpace("interieur", false);
  if (!reduced.matches && !location.hash) {
    updateSplit(heroSlider, 66);
    revealTimer = setTimeout(() => {
      heroSlider.classList.add("glide");
      updateSplit(heroSlider, 44);
    }, 320);
  }

  // A heart is the only action that writes a preference on this device.
  let saved = new Set();
  let persistent = true;
  function loadSaved() {
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey) || "[]");
      saved = new Set(ids.filter(id => cards.has(id)));
    } catch {
      persistent = false;
    }
  }

  function reflectSaved() {
    const count = one(".saved-link b");
    count.hidden = !saved.size;
    count.textContent = saved.size;
    for (const [id,card] of cards) {
      one(".save",card).setAttribute("aria-pressed",String(saved.has(id)));
    }
    if (current) viewerSave.setAttribute("aria-pressed", String(saved.has(current.dataset.id)));
    if (collection.open && !viewer.open) fillCollection();
  }

  function toggleSaved(card) {
    const id = card.dataset.id;
    const add = !saved.has(id);
    if (add) saved.add(id);
    else saved.delete(id);
    try {
      if (saved.size) localStorage.setItem(storageKey,JSON.stringify([...saved]));
      else localStorage.removeItem(storageKey);
      persistent = true;
    } catch {
      persistent = false;
    }
    reflectSaved();
    if (!persistent) notify(t("Stockage bloqué. Favoris temporaires.", "Storage unavailable. Favourites are temporary."));
    else if (!collection.open) notify(label(card) + t(add ? " ajouté aux favoris" : " retiré des favoris", add ? " saved" : " removed"));
  }

  function fillCollection() {
    one(".saved-info").textContent = !saved.size
      ? t("Touchez le cœur d’un style pour le retrouver ici.", "Tap the heart on a style to find it here.")
      : persistent ? t("Conservés dans ce navigateur.", "Saved in this browser.")
                   : t("Favoris temporaires. Stockage local bloqué.", "Favourites are temporary. Local storage is blocked.");
    const list = one(".chosen");
    const focusIndex = all(".save",list).indexOf(document.activeElement);
    list.replaceChildren(...[...saved].map(id => cards.get(id).cloneNode(true)));
    if (focusIndex !== -1) {
      const buttons = all(".save",list);
      (buttons[focusIndex] || buttons.at(-1) || one(".cta",collection)).focus();
    }
  }

  function openCollection() {
    fillCollection();
    collection.showModal();
  }

  function palette(card) {
    colours.replaceChildren(...card.dataset.colours.split(" ").map(code => {
      const hex = "#" + code;
      const button = document.createElement("button");
      button.title = t("Copier la couleur ", "Copy colour ") + hex;
      button.setAttribute("aria-label", button.title);
      const sample = document.createElement("i");
      sample.style.backgroundColor = hex;
      button.append(sample);
      button.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(hex);
          notify(hex + t(" copié.", " copied."));
        } catch {
          notify(hex);
        }
      });
      return button;
    }));
  }

  function show(card) {
    current = card;
    palette(card);
    feedback.textContent = "";
    one("#viewer-title").textContent = label(card);
    viewerSave.setAttribute("aria-pressed", String(saved.has(card.dataset.id)));
    one(".page-counter").textContent = (sequence.indexOf(card)+1) + " / " + sequence.length;
    for (const button of all(".next, .previous", viewer)) button.disabled = sequence.length === 1;
    if (!viewer.open) viewer.showModal();
    display(slider, card);
  }
  function openCard(card, fromCollection = false) {
    sequence = fromCollection ? [...saved].map(id => cards.get(id)) : all(".look",card.closest("[data-group]"));
    show(card);
  }
  function step(direction) {
    show(sequence[(sequence.indexOf(current) + direction + sequence.length) % sequence.length]);
  }

  function syncDemo() {
    const slug = one(".pills input:checked").id.slice(6);
    const card = cards.get("interieur-" + slug);
    demo.textContent = demo.dataset.label + " · " + label(card);
    demo.onclick = () => openCard(card);
  }
  one(".pills").addEventListener("change", syncDemo);
  syncDemo();

  for (const area of [one(".library"), collection]) {
    area.addEventListener("click", event => {
      const item = event.target.closest(".look");
      if (!item || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const card = cards.get(item.dataset.id);
      if (event.target.closest(".save")) toggleSaved(card);
      if (event.target.closest(".open-look")) {
        event.preventDefault();
        openCard(card, area === collection);
      }
    });
  }
  one(".saved-link").addEventListener("click", event => {
    event.preventDefault();
    openCollection();
  });
  one(".cta",collection).addEventListener("click", () => collection.close());
  viewerSave.addEventListener("click", () => toggleSaved(current));
  one(".previous",viewer).addEventListener("click", () => step(-1));
  one(".next",viewer).addEventListener("click", () => step(1));
  viewer.addEventListener("keydown", event => {
    if (event.target.matches("input")) return; // Arrows move the comparison handle.
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  });

  for (const modal of [viewer, collection]) {
    one(".close",modal).addEventListener("click", () => modal.close());
    modal.addEventListener("click", event => {
      if (event.target !== modal) return;
      const rect = modal.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
    });
    modal.addEventListener("close", () => {
      if (modal === viewer && collection.open) fillCollection();
      if (!viewer.open && !collection.open && /^#(style-|favoris$)/.test(location.hash)) {
        history.replaceState(null, "", location.pathname + location.search);
      }
    });
  }

  one(".share",viewer).addEventListener("click", async () => {
    const link = new URL(location.href);
    link.search = "";
    link.hash = "style-" + current.dataset.id;
    const url = link.href;
    if (navigator.share) {
      try {
        await navigator.share({title: "Deco Render · " + label(current), url});
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = t("Lien copié.", "Link copied.");
    } catch {
      feedback.textContent = url;
    }
  });

  function followLink() {
    const hash = location.hash;
    const card = cards.get(hash.slice(7));
    if (hash === "#favoris") openCollection();
    if (hash.startsWith("#style-") && card) {
      selectSpace(card.closest("[data-group]").dataset.group);
      openCard(card);
    }
    if (hash.startsWith("#espace-")) {
      selectSpace(hash.slice(8));
      one("#espaces").scrollIntoView({behavior:"instant"});
    }
  }
  loadSaved();
  reflectSaved();
  followLink();
  window.addEventListener("hashchange", followLink);
  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    loadSaved();
    reflectSaved();
  });
})();
