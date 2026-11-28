/* ============================================================
   Quite — site interactions
   Feature index, branch-map demo, mobile nav, reveal-on-scroll
   ============================================================ */

(() => {
  "use strict";

  /* ----------------------------------------------------------
     Feature index
     ---------------------------------------------------------- */
  const categories = [
    { id: "all", label: "All", icon: "layers" },
    { id: "chat", label: "Chat", icon: "chat" },
    { id: "branching", label: "Branching", icon: "branch" },
    { id: "sidebar", label: "Sidebar", icon: "panel" },
    { id: "providers", label: "Providers", icon: "globe" },
    { id: "roles", label: "System roles", icon: "cpu" },
    { id: "shortcuts", label: "Shortcuts", icon: "keyboard" },
    { id: "data", label: "Data & privacy", icon: "database" },
    { id: "desktop", label: "Desktop & design", icon: "monitor" },
  ];

  const features = [
    /* Chat */
    { cat: "chat", icon: "chat", title: "Minimal chat canvas", desc: "A calm, centered conversation column with a bottom-docked composer. No dashboards, no noise — just the thread." },
    { cat: "chat", icon: "zap", title: "Streaming replies", desc: "Replies stream in token by token. Updates are coalesced per animation frame so text glides instead of jittering." },
    { cat: "chat", icon: "book", title: "Markdown rendering", desc: "Assistant replies render headings, bold and italic, strikethrough, links, lists, blockquotes, tables, and inline code." },
    { cat: "chat", icon: "terminal", title: "Code blocks with copy", desc: "Fenced code blocks show a language label and a one-click copy button — even while the reply is still streaming." },
    { cat: "chat", icon: "edit", title: "Edit & resubmit", desc: "Edit any user message in place and resubmit with Ctrl/Cmd+Enter. The original thread stays intact as a branch." },
    { cat: "chat", icon: "refresh", title: "Regenerate as a branch", desc: "Ask again without losing the first answer. Each regeneration becomes a sibling reply you can switch back to." },
    { cat: "chat", icon: "branch", title: "Branch arrows", desc: "When a message has siblings, hover arrows appear with a 1 / 2 counter so you can walk between versions." },
    { cat: "chat", icon: "spark", title: "Auto chat titles", desc: "Quite asks the active model for a short, human title after your first message, with a snippet fallback." },
    { cat: "chat", icon: "arrow-up", title: "Smart autoscroll", desc: "The thread follows new tokens as they arrive, then politely stops when you scroll up to read." },
    { cat: "chat", icon: "keyboard", title: "Composer ergonomics", desc: "Enter sends, Shift+Enter adds a line, and the composer grows up to 200px before it starts scrolling." },
    { cat: "chat", icon: "copy", title: "Copy any message", desc: "Every message has a hover copy action, with a brief checkmark confirmation." },
    { cat: "chat", icon: "shield", title: "Loading & error states", desc: "Rotating Thinking / Writing / Generating states, inline API errors, and dismissible toast notifications." },

    /* Branching */
    { cat: "branching", icon: "branch", title: "Real branch tree", desc: "Messages are stored as nodes with a parentId. The visible chat is simply the path to the active leaf." },
    { cat: "branching", icon: "fork", title: "Fork to new chat", desc: "Copy any point in a conversation into a fresh chat. Forks are named automatically so they’re easy to spot." },
    { cat: "branching", icon: "map", title: "Conversation map", desc: "A full-screen SVG tree of the conversation, with every sibling branch laid out as a tidy vertical map." },
    { cat: "branching", icon: "layers", title: "Pan, zoom & fit", desc: "Zoom from 15% to 400%, drag to pan, use the +/− controls, or fit the whole tree to the window." },
    { cat: "branching", icon: "eye", title: "Hover previews", desc: "Hover any node to preview its role and message text without leaving the map." },
    { cat: "branching", icon: "arrow-right", title: "Jump to branch", desc: "Select a node and jump straight to the newest reply down that branch." },
    { cat: "branching", icon: "branch", title: "Active path & fork markers", desc: "The active path is drawn in emerald, and nodes with multiple children get a dashed fork ring." },
    { cat: "branching", icon: "refresh", title: "Legacy branch migration", desc: "Older conversations with variant arrays are migrated into real sibling branches on load." },

    /* Sidebar */
    { cat: "sidebar", icon: "panel", title: "Collapsible sidebar", desc: "A 256px sidebar that collapses to zero with a smooth transition, via button or Ctrl+D." },
    { cat: "sidebar", icon: "search", title: "Full-text chat search", desc: "Search chat titles and full message content as you type; Escape clears the query." },
    { cat: "sidebar", icon: "plus", title: "New chat guard", desc: "New chat focuses the composer if you’re already in a blank conversation instead of stacking empty chats." },
    { cat: "sidebar", icon: "trash", title: "Delete conversations", desc: "Delete a conversation from its hover action in the sidebar." },
    { cat: "sidebar", icon: "check", title: "Active conversation state", desc: "The current conversation is highlighted with a distinct surface and white text." },
    { cat: "sidebar", icon: "settings", title: "Settings entry", desc: "Settings sits at the bottom of the sidebar, one click from providers, roles, and shortcuts." },

    /* Providers */
    { cat: "providers", icon: "globe", title: "Eight provider presets", desc: "One-click templates for OpenAI, Anthropic, OpenRouter, Groq, DeepSeek, xAI, Google, and local Ollama." },
    { cat: "providers", icon: "terminal", title: "Any OpenAI-compatible API", desc: "Point Quite at any OpenAI-compatible /chat/completions endpoint, including vLLM, LM Studio, or your own gateway." },
    { cat: "providers", icon: "layers", title: "Multiple endpoints", desc: "Add, edit, switch, and delete as many providers as you need. Each keeps its own URL, key, and model list." },
    { cat: "providers", icon: "cpu", title: "Model library per provider", desc: "Every provider holds its own model IDs, with optional nicknames for the picker." },
    { cat: "providers", icon: "edit", title: "Model nicknames & editing", desc: "Add models inline, rename them, or remove them without leaving the provider editor." },
    { cat: "providers", icon: "search", title: "Searchable model picker", desc: "The picker searches model IDs and nicknames, groups results by provider, and closes on Escape or outside click." },
    { cat: "providers", icon: "message", title: "Per-chat model memory", desc: "Each conversation remembers its endpoint and model, so switching chats doesn’t switch models underneath you." },
    { cat: "providers", icon: "zap", title: "OpenRouter attribution", desc: "OpenRouter requests automatically include HTTP-Referer and X-Title attribution headers." },
    { cat: "providers", icon: "key", title: "Masked API keys", desc: "API keys use a masked password field and stay in the local database; the provider editor never displays them in plain text." },

    /* System roles */
    { cat: "roles", icon: "cpu", title: "Reusable system roles", desc: "Store multiple named system prompts and reuse them across chats." },
    { cat: "roles", icon: "check", title: "Default role", desc: "Choose which role is the default for new conversations; the active default is marked in green." },
    { cat: "roles", icon: "edit", title: "Role editor", desc: "Create, rename, and rewrite roles in a dedicated editor with a multiline prompt field." },
    { cat: "roles", icon: "trash", title: "Safe role deletion", desc: "Deletion is disabled when only one role remains, so there’s always a default." },
    { cat: "roles", icon: "message", title: "Prompt-first requests", desc: "The selected system prompt is sent as the first message of every request." },

    /* Shortcuts */
    { cat: "shortcuts", icon: "keyboard", title: "Six global shortcuts", desc: "Six global defaults: focus composer, model picker, sidebar, settings, new chat, and conversation map." },
    { cat: "shortcuts", icon: "command", title: "Custom shortcut recorder", desc: "Click any key badge and press a new combination. Escape cancels; Enter or Space confirms." },
    { cat: "shortcuts", icon: "keyboard", title: "Typing-safe matching", desc: "Shortcuts are ignored while you’re typing in another input, so they never hijack normal text entry." },
    { cat: "shortcuts", icon: "refresh", title: "Reset all bindings", desc: "Restore every default binding from one button, with a confirmation dialog." },
    { cat: "shortcuts", icon: "close", title: "Layered Escape", desc: "Escape closes the recorder, dialogs, and editors one level at a time instead of dumping you out." },
    { cat: "shortcuts", icon: "database", title: "Persisted keymap", desc: "Your keymap is saved with the rest of your settings and restored on the next launch." },

    /* Data & privacy */
    { cat: "data", icon: "database", title: "Local JSON database", desc: "Conversations and settings are stored as pretty-printed JSON at Electron userData/quite_db.json." },
    { cat: "data", icon: "shield", title: "Atomic writes", desc: "Saves write to a temporary file and rename it into place, reducing the chance of a half-written database." },
    { cat: "data", icon: "monitor", title: "Browser storage fallback", desc: "When Electron isn’t available, the same database falls back to localStorage for browser preview." },
    { cat: "data", icon: "refresh", title: "Auto-save everything", desc: "Messages, titles, providers, roles, and shortcuts are persisted whenever they change." },
    { cat: "data", icon: "lock", title: "No account, no cloud", desc: "No sign-up, no account, no cloud sync. Nothing is uploaded by the app itself." },
    { cat: "data", icon: "key", title: "Session key cache", desc: "Provider keys are cached in memory for the running session so requests don’t re-read the database." },
    { cat: "data", icon: "layers", title: "Settings migration", desc: "Legacy globalSystemPrompt settings are migrated into the newer systemRoles format on load." },
    { cat: "data", icon: "check", title: "Toast confirmations", desc: "Saving a provider or role shows a small confirmation toast." },

    /* Desktop & design */
    { cat: "desktop", icon: "monitor", title: "Electron desktop shell", desc: "Ships as an Electron app for Windows, macOS, and Linux with a 1200×800 default window." },
    { cat: "desktop", icon: "panel", title: "Hidden title bar", desc: "The native title bar is hidden; the app draws its own chrome and leaves room for window controls." },
    { cat: "desktop", icon: "sliders", title: "Platform-aware controls", desc: "Title-bar padding adapts to Windows/Linux overlays versus macOS traffic lights." },
    { cat: "desktop", icon: "shield", title: "Secure renderer", desc: "The renderer runs with context isolation on and Node integration off, behind a narrow preload bridge." },
    { cat: "desktop", icon: "spark", title: "Dark app palette", desc: "The whole interface uses the app’s palette: #212121 canvas, #171717 sidebar, #2f2f2f composer, emerald accents." },
    { cat: "desktop", icon: "sliders", title: "Custom scrollbars", desc: "Thin custom scrollbars match the dark UI and brighten on hover." },
    { cat: "desktop", icon: "zap", title: "Purposeful motion", desc: "Fades, message entry, branch-map transitions, and loading dots add feedback without slowing the app down." },
    { cat: "desktop", icon: "eye", title: "Hover-reveal actions", desc: "Message actions and delete buttons reveal on hover, keeping the thread quiet until you need them." },
    { cat: "desktop", icon: "check", title: "Accessible labels", desc: "Icon buttons carry titles and aria-labels; the map and editors are keyboard reachable." },
    { cat: "desktop", icon: "monitor", title: "Minimum window size", desc: "The desktop window refuses to shrink below 800×600 so the chat layout stays usable." },
  ];

  const tabsEl = document.getElementById("featureTabs");
  const gridEl = document.getElementById("featureGrid");
  const countEl = document.getElementById("featureCount");
  const contextEl = document.getElementById("featureContext");
  const searchEl = document.getElementById("featureSearch");

  let activeCategory = "all";

  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));

  const categoryLabel = (id) =>
    categories.find((category) => category.id === id)?.label ?? id;

  const categoryCount = (id) =>
    id === "all" ? features.length : features.filter((feature) => feature.cat === id).length;

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.innerHTML = categories
      .map((category) => {
        const active = category.id === activeCategory;
        return `<button class="feature-tab${active ? " active" : ""}" type="button" role="tab" aria-selected="${active}" data-category="${category.id}">
          <svg class="icon" aria-hidden="true"><use href="#i-${category.icon}"/></svg>
          ${category.label}
          <span class="tab-count">${categoryCount(category.id)}</span>
        </button>`;
      })
      .join("");
  }

  function renderFeatures() {
    if (!gridEl) return;
    const query = (searchEl?.value || "").trim().toLowerCase();

    let visible = features;
    if (query) {
      visible = features.filter((feature) => {
        const haystack = `${feature.title} ${feature.desc} ${categoryLabel(feature.cat)}`.toLowerCase();
        return haystack.includes(query);
      });
    } else if (activeCategory !== "all") {
      visible = features.filter((feature) => feature.cat === activeCategory);
    }

    gridEl.innerHTML = visible.length
      ? visible
          .map(
            (feature, index) => `<article class="feature-card" style="animation-delay:${Math.min(index * 12, 144)}ms">
              <div class="feature-card-top">
                <span class="feature-icon"><svg class="icon" aria-hidden="true"><use href="#i-${feature.icon}"/></svg></span>
                <span class="feature-cat">${escapeHtml(categoryLabel(feature.cat))}</span>
              </div>
              <h3>${escapeHtml(feature.title)}</h3>
              <p>${escapeHtml(feature.desc)}</p>
            </article>`
          )
          .join("")
      : `<div class="feature-empty">
          <svg class="icon" aria-hidden="true"><use href="#i-search"/></svg>
          <strong>No features match “${escapeHtml(searchEl?.value || "")}”</strong>
          <span>Try a broader term like “branch”, “model”, or “local”.</span>
        </div>`;

    if (countEl) {
      countEl.textContent = `${visible.length} feature${visible.length === 1 ? "" : "s"}`;
    }
    if (contextEl) {
      contextEl.textContent = query
        ? `Search results across all ${categories.length - 1} areas`
        : activeCategory === "all"
          ? `Across ${categories.length - 1} areas of the app`
          : `${categoryLabel(activeCategory)} · ${visible.length} of ${features.length} features`;
    }

    renderTabs();
  }

  if (tabsEl) {
    tabsEl.addEventListener("click", (event) => {
      const button = event.target.closest("[data-category]");
      if (!button) return;
      activeCategory = button.dataset.category;
      if (searchEl) searchEl.value = "";
      renderFeatures();
    });

    tabsEl.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      const buttons = [...tabsEl.querySelectorAll("[data-category]")];
      const current = buttons.indexOf(document.activeElement);
      if (current === -1) return;
      event.preventDefault();
      const next = (current + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next].focus();
      buttons[next].click();
    });
  }

  if (searchEl) {
    searchEl.addEventListener("input", renderFeatures);
    searchEl.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      searchEl.value = "";
      renderFeatures();
    });
  }

  renderFeatures();

  /* ----------------------------------------------------------
     Conversation map demo
     ---------------------------------------------------------- */
  const mapSvg = document.getElementById("mapSvg");
  const mapViewport = document.getElementById("mapViewport");
  const mapZoomLabel = document.getElementById("mapZoomLabel");
  const mapSelectedRing = document.getElementById("mapSelectedRing");
  const mapDetailRole = document.getElementById("mapDetailRole");
  const mapDetailText = document.getElementById("mapDetailText");

  const mapNodes = {
    root: { role: "You", x: 200, y: 35, text: "How do branches work in Quite?" },
    a1: { role: "Assistant", x: 130, y: 117, text: "Every reply is a node. The visible conversation is the path from the root down to the active leaf." },
    a2: { role: "Assistant", x: 270, y: 117, text: "Think of the thread as a tree. Regenerating adds a sibling instead of deleting the old answer." },
    u2: { role: "You", x: 130, y: 199, text: "Show me what happens when I regenerate a reply." },
    a3: { role: "Assistant", x: 70, y: 281, text: "Regenerating creates a new sibling branch, leaving the first response untouched." },
    a4: { role: "Assistant", x: 190, y: 281, text: "The old answer is kept as a sibling branch, so you can compare both replies and jump back whenever you want." },
    a5: { role: "Assistant", x: 270, y: 199, text: "You can jump between branches with the 1 / 2 arrows, or open the map to see the whole tree." },
  };

  let selectedNode = "a4";
  let mapScale = 1;
  let mapTx = 0;
  let mapTy = 0;
  let panStart = null;

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function applyMapView() {
    if (mapViewport) {
      mapViewport.setAttribute("transform", `translate(${mapTx} ${mapTy}) scale(${mapScale})`);
    }
    if (mapZoomLabel) {
      mapZoomLabel.textContent = `${Math.round(mapScale * 100)}%`;
    }
  }

  function selectMapNode(id) {
    const node = mapNodes[id];
    if (!node) return;
    selectedNode = id;
    if (mapDetailRole) mapDetailRole.textContent = node.role;
    if (mapDetailText) mapDetailText.textContent = node.text;
    if (mapSelectedRing) {
      mapSelectedRing.setAttribute("cx", node.x);
      mapSelectedRing.setAttribute("cy", node.y);
    }
    document.querySelectorAll(".map-node-group").forEach((group) => {
      group.setAttribute("aria-pressed", group.dataset.node === id ? "true" : "false");
    });
  }

  document.querySelectorAll(".map-node-group").forEach((group) => {
    group.addEventListener("click", () => selectMapNode(group.dataset.node));
    group.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      selectMapNode(group.dataset.node);
    });
  });

  function zoomMap(factor) {
    const next = clamp(mapScale * factor, 0.5, 2.5);
    const centerX = 200;
    const centerY = 165;
    mapTx = centerX - (centerX - mapTx) * (next / mapScale);
    mapTy = centerY - (centerY - mapTy) * (next / mapScale);
    mapScale = next;
    applyMapView();
  }

  document.getElementById("mapZoomIn")?.addEventListener("click", () => zoomMap(1.25));
  document.getElementById("mapZoomOut")?.addEventListener("click", () => zoomMap(0.8));
  document.getElementById("mapFit")?.addEventListener("click", () => {
    mapScale = 1;
    mapTx = 0;
    mapTy = 0;
    applyMapView();
  });

  if (mapSvg) {
    mapSvg.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      if (event.target.closest(".map-node-group")) return;
      panStart = { x: event.clientX, y: event.clientY, tx: mapTx, ty: mapTy };
      mapSvg.setPointerCapture(event.pointerId);
    });

    mapSvg.addEventListener("pointermove", (event) => {
      if (!panStart) return;
      const rect = mapSvg.getBoundingClientRect();
      const scale = Math.min(rect.width / 400, rect.height / 330) || 1;
      mapTx = panStart.tx + (event.clientX - panStart.x) / scale;
      mapTy = panStart.ty + (event.clientY - panStart.y) / scale;
      applyMapView();
    });

    const endPan = (event) => {
      if (!panStart) return;
      panStart = null;
      if (mapSvg.hasPointerCapture?.(event.pointerId)) {
        mapSvg.releasePointerCapture(event.pointerId);
      }
    };

    mapSvg.addEventListener("pointerup", endPan);
    mapSvg.addEventListener("pointercancel", endPan);
  }

  /* ----------------------------------------------------------
     Toast + demo actions
     ---------------------------------------------------------- */
  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 3600);
  }

  document.getElementById("mapJump")?.addEventListener("click", () => {
    showToast(`Preview only — the real app jumps to the ${selectedNode === "root" ? "start" : "newest reply"} of this branch.`);
  });

  document.getElementById("mapFork")?.addEventListener("click", () => {
    showToast("Preview only — the real app copies this path into a new chat named “(fork)”.");
  });

  document.getElementById("mapClose")?.addEventListener("click", () => {
    showToast("Preview only — in the app, Esc or the close button dismisses the conversation map.");
  });

  /* ----------------------------------------------------------
     Typing word cycle (matches the app's loading indicator)
     ---------------------------------------------------------- */
  const typingWord = document.getElementById("typingWord");
  const loadingWords = ["Thinking", "Writing", "Generating", "Drafting", "Reasoning", "Composing"];
  let wordIndex = 1;

  if (typingWord && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.setInterval(() => {
      wordIndex = (wordIndex + 1) % loadingWords.length;
      typingWord.textContent = loadingWords[wordIndex];
      typingWord.style.animation = "none";
      void typingWord.offsetWidth;
      typingWord.style.animation = "";
    }, 1900);
  }

  /* ----------------------------------------------------------
     Mobile navigation
     ---------------------------------------------------------- */
  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");

  function closeMenu() {
    navLinks?.classList.remove("open");
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.setAttribute("aria-label", "Open navigation");
  }

  menuToggle?.addEventListener("click", () => {
    const isOpen = navLinks?.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(Boolean(isOpen)));
    menuToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });

  navLinks?.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));

  document.addEventListener("click", (event) => {
    if (!navLinks?.classList.contains("open")) return;
    if (navLinks.contains(event.target) || menuToggle?.contains(event.target)) return;
    closeMenu();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 760) closeMenu();
  });

  /* ----------------------------------------------------------
     Global "/" search focus
     ---------------------------------------------------------- */
  function isTypingTarget(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !isTypingTarget(event.target) && searchEl) {
      event.preventDefault();
      document.getElementById("features")?.scrollIntoView({ behavior: "smooth", block: "start" });
      window.setTimeout(() => searchEl.focus(), 320);
    }
  });

  /* ----------------------------------------------------------
     Reveal on scroll
     ---------------------------------------------------------- */
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("visible"));
  }

  /* ----------------------------------------------------------
     Footer year
     ---------------------------------------------------------- */
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  selectMapNode("a4");
  applyMapView();
})();
