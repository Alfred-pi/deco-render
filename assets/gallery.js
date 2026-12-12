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
  const loads = new WeakMap();
  let current, sequence, notificationTimer, revealTimer;

  function notify(message, manual = false) {
    const output = viewer.open ? feedback : status;
    clearTimeout(notificationTimer);
    output.classList.toggle("manual", manual);
    output.textContent = message;
    if (!manual) notificationTimer = setTimeout(() => { output.textContent = ""; }, 2400);
  }

  function updateSplit(stage, value) {
    const input = one("input", stage);
    input.value = value;
    const before = input.valueAsNumber;
    stage.style.setProperty("--split", before + "%");
    one(".before",stage).hidden = before < 30;
    one(".after",stage).hidden = before > 70;
    stage.classList.toggle("compact-label", before > 48);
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

  function imageState(stage, state) {
    const loading = state === "loading";
    const failed = state === "failed";
    const retry = one(".retry", stage);
    const input = one("input", stage);
    stage.classList.toggle("unavailable", failed);
    if (loading) stage.setAttribute("aria-busy", "true");
    else stage.removeAttribute("aria-busy");
    input.disabled = loading || failed;
    retry.hidden = !failed;
    one(".image-state span", stage).textContent = failed
      ? t("La photo n’a pas pu être chargée.", "This photo couldn’t load.")
      : loading ? t("Chargement…", "Loading…") : "";
  }

  // Decode both sides before swapping, including when the visitor switches very quickly.
  async function display(stage, card) {
    const group = card.closest("[data-group]").dataset;
    const request = { card };
    loads.set(stage, request);
    const before = one("[data-avant]",stage);
    const after = one("[data-apres]",stage);
    const pair = [group.before, one(".open-look", card).href];
    imageState(stage, "loading");
    try {
      await Promise.all(pair.map(src => {
        const photo = new Image();
        photo.src = src;
        return photo.decode();
      }));
    } catch {
      if (loads.get(stage) === request) imageState(stage, "failed");
      return;
    }
    if (loads.get(stage) !== request) return;
    stage.classList.remove("glide");
    before.src = pair[0];
    before.alt = group.description;
    after.src = pair[1];
    after.alt = one("img",card).alt;
    updateSplit(stage, stage === slider ? 34 : 44);
    imageState(stage, "ready");
    if (!reduced.matches) {
      for (const image of [before,after]) {
        image.animate([{opacity:.5}, {opacity:1}], {duration:260, easing:"ease-out"});
      }
    }
  }

  for (const stage of [heroSlider, slider]) {
    one(".retry",stage).addEventListener("click", async () => {
      const card = loads.get(stage)?.card || cards.get("interieur-japandi");
      await display(stage, card);
      if (stage.closest("dialog:not([open])") || loads.get(stage)?.card !== card) return;
      one(stage.classList.contains("unavailable") ? ".retry" : "input",stage).focus({preventScroll:true});
    });
  }

  function selectSpace(key, swap = true) {
    const group = groups.find(node => node.dataset.group === key);
    if (!group) return;
    clearTimeout(revealTimer);
    const changed = group.hidden;
    groups.forEach(node => { node.hidden = node !== group; });
    all("[data-space]").forEach(tab => tab.setAttribute("aria-pressed", String(tab.dataset.space === key)));
    const first = one(".look",group);
    one("figcaption",hero).textContent = group.dataset.name + " · " + label(first);
    one(".scene-style",hero).textContent = " · " + label(first);
    if (swap && (changed || heroSlider.classList.contains("unavailable"))) display(heroSlider, first);
  }
  for (const tab of all("[data-space]")) {
    tab.addEventListener("click", () => selectSpace(tab.dataset.space));
  }
  selectSpace("interieur", false);
  for (const image of all("img",heroSlider)) {
    const checkInitial = () => {
      if (!loads.has(heroSlider) && image.naturalWidth === 0) imageState(heroSlider,"failed");
    };
    if (image.complete) checkInitial();
    else image.addEventListener("error", checkInitial, {once:true});
  }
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
    count.textContent = saved.size || "";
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
    else if (!collection.open || viewer.open) notify(t(add ? "Ajouté aux favoris" : "Retiré des favoris", add ? "Saved to favourites" : "Removed from favourites"));
  }

  function fillCollection() {
    one(".saved-info").textContent = !saved.size
      ? t("Touchez le cœur d’un style pour le retrouver ici.", "Tap the heart on a style to find it here.")
      : persistent ? t("Conservés dans ce navigateur.", "Saved in this browser.")
                   : t("Favoris temporaires. Stockage local bloqué.", "Favourites are temporary. Local storage is blocked.");
    const list = one(".chosen");
    const focused = document.activeElement?.closest(".chosen .look");
    const index = [...list.children].indexOf(focused);
    const existing = new Map([...list.children].map(item => [item.dataset.id, item]));
    for (const [id, item] of existing) if (!saved.has(id)) item.remove();
    for (const id of saved) {
      if (existing.has(id)) continue;
      const card = cards.get(id);
      const copy = card.cloneNode(true);
      const space = document.createElement("small");
      space.textContent = card.closest("[data-group]").dataset.name;
      one(".open-look",copy).append(space);
      list.append(copy);
    }
    if (focused && !focused.isConnected) {
      const next = list.children[index] || list.lastElementChild;
      (next ? one(".save",next) : one(".cta",collection)).focus();
    }
  }

  function openCollection() {
    status.textContent = "";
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
      const codeLabel = document.createElement("span");
      codeLabel.textContent = hex;
      button.append(sample, codeLabel);
      button.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(hex);
          if (current === card && viewer.open) notify(hex + t(" copié", " copied"));
        } catch {
          if (current === card && viewer.open) notify(hex, true);
        }
      });
      return button;
    }));
  }

  function show(card) {
    current = card;
    palette(card);
    status.textContent = feedback.textContent = "";
    const space = card.closest("[data-group]").dataset.name;
    one(".space-name",viewer).textContent = space;
    one(".materials",viewer).textContent = card.dataset.materials;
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
    demo.setAttribute("aria-label", demo.dataset.label + " · " + label(card));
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
    if (event.target.matches("input") || sequence.length < 2 || event.altKey || event.metaKey || event.ctrlKey) return; // Arrows move the comparison handle.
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
    const card = current;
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
      if (current === card && viewer.open) notify(t("Lien copié", "Link copied"));
    } catch {
      if (current === card && viewer.open) notify(url,true);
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
