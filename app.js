let items = [];
let activeCategory = "전체";
let visibleLimit = 20;
let sortDirection = "desc";

const badgeStyles = {
  "IT·개발": ["#eaf0ff", "#155eef"],
  "뉴스": ["#eaf0ff", "#155eef"],
  "제품 출시": ["#eaf0ff", "#155eef"],
  "연구 주제": ["#ecfdf3", "#067647"],
  "특허": ["#fffaeb", "#b54708"],
  "기사": ["#eef4ff", "#3538cd"],
  "커뮤니티": ["#fdf2fa", "#c11574"],
  "기타": ["#f2f4f7", "#344054"]
};

const coverSvg = {
  news: `<svg viewBox="0 0 96 104" aria-hidden="true"><rect width="96" height="104" fill="#eef4ff"/><rect x="17" y="25" width="62" height="54" rx="5" fill="#3538cd"/><path d="M27 39h42M27 52h42M27 65h30" stroke="#fff" stroke-width="5"/></svg>`,
  product: `<svg viewBox="0 0 96 104" aria-hidden="true"><rect width="96" height="104" fill="#d1e0ff"/><path d="M18 81l23-31 18 20 12-14 12 12v23H18z" fill="#84adff"/><circle cx="70" cy="28" r="9" fill="#fff" opacity=".8"/></svg>`,
  research: `<svg viewBox="0 0 96 104" aria-hidden="true"><rect width="96" height="104" fill="#ddf4ee"/><circle cx="48" cy="52" r="28" fill="#75cdba"/><circle cx="48" cy="52" r="13" fill="#fff" opacity=".9"/><path d="M48 24v56M20 52h56" stroke="#fff" stroke-width="2" opacity=".5"/></svg>`,
  patent: `<svg viewBox="0 0 96 104" aria-hidden="true"><rect width="96" height="104" fill="#fef0c7"/><rect x="20" y="23" width="56" height="58" rx="6" fill="#dc9853"/><path d="M31 40h34M31 52h34M31 64h24" stroke="#fff" stroke-width="5"/></svg>`,
  article: `<svg viewBox="0 0 96 104" aria-hidden="true"><rect width="96" height="104" fill="#eef4ff"/><rect x="18" y="21" width="60" height="62" rx="5" fill="#3538cd"/><path d="M28 37h40M28 49h40M28 61h28" stroke="#fff" stroke-width="4"/></svg>`,
  community: `<svg viewBox="0 0 96 104" aria-hidden="true"><rect width="96" height="104" fill="#fbe7f6"/><circle cx="48" cy="52" r="27" fill="#ce5fa8"/><circle cx="48" cy="52" r="12" fill="#fff" opacity=".85"/><path d="M48 25v54M21 52h54" stroke="#fff" stroke-width="2" opacity=".45"/></svg>`
};

const feedList = document.querySelector("#feed-list");
const itemCount = document.querySelector("#item-count");
const topicTabs = document.querySelector(".topic-tabs");
const topicEditorBackdrop = document.querySelector(".topic-editor-backdrop");
const topicEditorList = document.querySelector(".topic-editor-list");
const defaultTopics = ["IT·개발", "뉴스", "제품 출시", "연구 주제", "특허", "기사", "커뮤니티", "기타"];
const topicSettingsKey = "newsHubTopics";

function loadTopicSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(topicSettingsKey));
    if (saved && Array.isArray(saved.order)) {
      const deleted = Array.isArray(saved.deleted) ? saved.deleted.filter(topic => defaultTopics.includes(topic)) : [];
      const custom = Array.isArray(saved.custom)
        ? saved.custom.map(topic => String(topic).trim()).filter(topic => topic && topic.length <= 30 && !defaultTopics.includes(topic) && topic !== "전체")
        : saved.order.filter(topic => !defaultTopics.includes(topic) && topic !== "전체");
      const available = [...defaultTopics.filter(topic => !deleted.includes(topic)), ...new Set(custom)];
      const valid = saved.order.filter(topic => available.includes(topic));
      const newlyAddedDefaults = defaultTopics.filter(topic => !saved.order.includes(topic) && !deleted.includes(topic));
      const order = [...new Set([...newlyAddedDefaults, ...valid, ...available.filter(topic => !valid.includes(topic))])];
      return {
        order,
        visible: Array.isArray(saved.visible)
          ? [...new Set([...saved.visible.filter(topic => available.includes(topic)), ...newlyAddedDefaults])]
          : [...available],
        custom: [...new Set(custom)],
        deleted
      };
    }
  } catch {
    // Use the default topic order when storage is unavailable or invalid.
  }
  return { order: [...defaultTopics], visible: [...defaultTopics], custom: [], deleted: [] };
}

const savedTopicSettings = loadTopicSettings();
let topicOrder = savedTopicSettings.order;
let visibleTopics = new Set(savedTopicSettings.visible);
let customTopics = new Set(savedTopicSettings.custom);
let topicChangesSaved = false;

function matchesTopic(item, topic) {
  if (defaultTopics.includes(topic)) return item.category === topic;
  const searchable = [item.title, item.summary, item.source, item.category, ...(item.tags || [])].join(" ").toLowerCase();
  return searchable.includes(topic.toLowerCase());
}

function renderTopicTabs() {
  if (activeCategory !== "전체" && !visibleTopics.has(activeCategory)) activeCategory = "전체";
  const active = activeCategory;
  topicTabs.querySelectorAll(".topic-tab").forEach(tab => tab.remove());
  const orderedVisibleTopics = topicOrder.filter(topic => visibleTopics.has(topic));
  const tabs = ["전체", ...orderedVisibleTopics].map(category => {
    const button = document.createElement("button");
    button.className = `topic-tab${category === active ? " active" : ""}`;
    button.type = "button";
    button.dataset.category = category;
    button.textContent = category;
    return button;
  });
  topicTabs.querySelector(".topic-edit-button").before(...tabs);
}

function renderTopicEditor() {
  topicEditorList.innerHTML = topicOrder.length ? topicOrder.map((topic, index) => `
    <div class="topic-editor-row${customTopics.has(topic) ? " custom" : ""}" data-topic="${escapeHtml(topic)}">
      <input class="topic-editor-check" type="checkbox" aria-label="${escapeHtml(topic)} 탭 표시" ${visibleTopics.has(topic) ? "checked" : ""}>
      <span class="topic-editor-name">${escapeHtml(topic)}</span>
      <button class="topic-order-button" type="button" data-direction="up" aria-label="${escapeHtml(topic)} 위로" ${index === 0 ? "disabled" : ""}>↑</button>
      <button class="topic-order-button" type="button" data-direction="down" aria-label="${escapeHtml(topic)} 아래로" ${index === topicOrder.length - 1 ? "disabled" : ""}>↓</button>
      <button class="topic-delete-button" type="button" aria-label="${escapeHtml(topic)} 주제 삭제" title="주제 삭제">×</button>
    </div>
  `).join("") : `<p class="topic-empty">표시할 주제가 없습니다. 새 주제를 추가해 주세요.</p>`;
}

function openTopicEditor() {
  topicChangesSaved = false;
  renderTopicEditor();
  document.querySelector(".topic-add-status").textContent = "제목, 요약, 출처 또는 태그에 키워드가 포함된 소식을 모읍니다.";
  document.querySelector(".topic-add-status").classList.remove("error");
  topicEditorBackdrop.classList.add("open");
  topicEditorBackdrop.setAttribute("aria-hidden", "false");
  document.querySelector(".topic-edit-button").setAttribute("aria-expanded", "true");
  document.querySelector(".topic-editor-close").focus();
}

function closeTopicEditor() {
  if (!topicChangesSaved) {
    const saved = loadTopicSettings();
    topicOrder = saved.order;
    visibleTopics = new Set(saved.visible);
    customTopics = new Set(saved.custom);
  }
  topicEditorBackdrop.classList.remove("open");
  topicEditorBackdrop.setAttribute("aria-hidden", "true");
  document.querySelector(".topic-edit-button").setAttribute("aria-expanded", "false");
  document.querySelector(".topic-edit-button").focus();
}

renderTopicTabs();

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", "\"": "&quot;"
  })[character]);
}

function safeUrl(value) {
  try {
    const url = new URL(value, window.location.href);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "#";
  } catch {
    return "#";
  }
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  }).format(date);
}

function getSavedIds() {
  try {
    return JSON.parse(localStorage.getItem("newsHubSaved") || "[]");
  } catch {
    return [];
  }
}

function setSavedIds(ids) {
  localStorage.setItem("newsHubSaved", JSON.stringify(ids));
}

function render(itemsToRender) {
  const visibleItems = itemsToRender.slice(0, visibleLimit);
  const emptyState = document.querySelector("#empty-state");
  emptyState.hidden = itemsToRender.length > 0;
  if (!itemsToRender.length) {
    const hasQuery = searchInput.value.trim().length > 0;
    emptyState.querySelector("h2").textContent = hasQuery ? "검색 결과가 없습니다" : "이 주제의 소식이 없습니다";
    emptyState.querySelector("p").textContent = hasQuery
      ? "다른 키워드로 검색하거나 주제 탭을 바꿔 보세요."
      : "다른 주제를 선택하거나 검색어를 입력해 보세요.";
  }
  feedList.innerHTML = visibleItems.map((item, index) => {
    const category = item.category || "기타";
    const styles = badgeStyles[category] || badgeStyles["기타"];
    const coverType = item.coverType || "news";
    const saved = getSavedIds().includes(item.id);

    return `
      <article class="feed-card" data-category="${escapeHtml(category)}" data-index="${index}">
        <a class="card-cover" href="${safeUrl(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(item.title)} 원문 보기">
          ${coverSvg[coverType] || coverSvg.news}
        </a>
        <div class="card-content">
          <span class="category-badge" style="--badge-bg:${styles[0]};--badge-text:${styles[1]}">${escapeHtml(category)}</span>
          <h2><a href="${safeUrl(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a></h2>
          <p class="summary">${escapeHtml(item.summary)}</p>
          <div class="meta">${escapeHtml(item.source)} · ${escapeHtml(formatTime(item.publishedAt || item.time))}</div>
        </div>
        <button class="bookmark${saved ? " active" : ""}" type="button" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.title)} 북마크" aria-pressed="${saved}">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"></path></svg>
        </button>
      </article>
    `;
  }).join("");

  itemCount.textContent = itemsToRender.length;
  document.querySelector(".load-more").hidden = visibleItems.length >= itemsToRender.length;
}

function filteredItems() {
  const query = searchInput.value.trim().toLowerCase();
  return items
    .filter(item => activeCategory === "전체" || matchesTopic(item, activeCategory))
    .filter(item => !query || [item.title, item.summary, item.source, item.category, ...(item.tags || [])].join(" ").toLowerCase().includes(query))
    .sort((a, b) => sortDirection === "desc" ?
      new Date(b.publishedAt || b.time || 0) - new Date(a.publishedAt || a.time || 0) :
      new Date(a.publishedAt || a.time || 0) - new Date(b.publishedAt || b.time || 0));
}

async function loadNews() {
  try {
    const response = await fetch("./data/news.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    items = Array.isArray(payload.items) ? payload.items : [];
  } catch (error) {
    console.error("소식 데이터를 불러오지 못했습니다.", error);
  }

  const updated = document.querySelector(".feed-heading p");
  render(filteredItems());
}

const searchToggle = document.querySelector(".search-toggle");
const searchPanel = document.querySelector(".search-panel");
const searchInput = document.querySelector(".search-box input");

function setSearch(open) {
  searchPanel.classList.toggle("open", open);
  searchPanel.setAttribute("aria-hidden", String(!open));
  searchToggle.setAttribute("aria-expanded", String(open));
  if (open) requestAnimationFrame(() => searchInput.focus());
}

searchToggle.addEventListener("click", () => setSearch(!searchPanel.classList.contains("open")));
document.querySelector(".bottom-item[data-view='search']").addEventListener("click", () => setSearch(true));
document.querySelector(".topic-edit-button").addEventListener("click", openTopicEditor);
document.querySelector(".topic-editor-close").addEventListener("click", closeTopicEditor);
topicEditorBackdrop.addEventListener("click", event => {
  if (event.target === topicEditorBackdrop) closeTopicEditor();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && topicEditorBackdrop.classList.contains("open")) closeTopicEditor();
});

topicTabs.addEventListener("click", event => {
  const tab = event.target.closest(".topic-tab");
  if (!tab) return;
  activeCategory = tab.dataset.category;
  visibleLimit = 20;
  topicTabs.querySelectorAll(".topic-tab").forEach(current => current.classList.toggle("active", current === tab));
  render(filteredItems());
  tab.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
});

topicEditorList.addEventListener("change", event => {
  const row = event.target.closest(".topic-editor-row");
  if (!row || !event.target.matches(".topic-editor-check")) return;
  if (event.target.checked) visibleTopics.add(row.dataset.topic);
  else visibleTopics.delete(row.dataset.topic);
});

topicEditorList.addEventListener("click", event => {
  const deleteButton = event.target.closest(".topic-delete-button");
  if (deleteButton) {
    const topic = deleteButton.closest(".topic-editor-row").dataset.topic;
    topicOrder = topicOrder.filter(current => current !== topic);
    visibleTopics.delete(topic);
    if (customTopics.has(topic)) customTopics.delete(topic);
    renderTopicEditor();
    return;
  }

  const button = event.target.closest(".topic-order-button");
  if (!button || button.disabled) return;
  const row = button.closest(".topic-editor-row");
  const index = topicOrder.indexOf(row.dataset.topic);
  const nextIndex = button.dataset.direction === "up" ? index - 1 : index + 1;
  if (index < 0 || nextIndex < 0 || nextIndex >= topicOrder.length) return;
  [topicOrder[index], topicOrder[nextIndex]] = [topicOrder[nextIndex], topicOrder[index]];
  renderTopicEditor();
});

document.querySelector(".topic-add-form").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.querySelector("#topic-new-name");
  const status = document.querySelector(".topic-add-status");
  const topic = input.value.trim();
  const duplicate = topicOrder.some(current => current.toLocaleLowerCase() === topic.toLocaleLowerCase());

  if (!topic || topic === "전체" || defaultTopics.includes(topic) || duplicate) {
    status.textContent = "이미 있거나 사용할 수 없는 주제입니다. 다른 키워드를 입력하세요.";
    status.classList.add("error");
    input.focus();
    return;
  }

  topicOrder.push(topic);
  customTopics.add(topic);
  visibleTopics.add(topic);
  input.value = "";
  status.textContent = `‘${topic}’ 주제를 추가했습니다. 저장하면 탭에 표시됩니다.`;
  status.classList.remove("error");
  renderTopicEditor();
  input.focus();
});

document.querySelector(".topic-editor-reset").addEventListener("click", () => {
  topicOrder = [...defaultTopics];
  visibleTopics = new Set(defaultTopics);
  customTopics = new Set();
  document.querySelector(".topic-add-status").textContent = "기본 주제를 복원했습니다. 저장하면 적용됩니다.";
  document.querySelector(".topic-add-status").classList.remove("error");
  renderTopicEditor();
});

document.querySelector(".topic-editor-save").addEventListener("click", () => {
  const checked = new Set([...topicEditorList.querySelectorAll(".topic-editor-check:checked")].map(input => input.closest(".topic-editor-row").dataset.topic));
  visibleTopics = checked;
  const deleted = defaultTopics.filter(topic => !topicOrder.includes(topic));
  localStorage.setItem(topicSettingsKey, JSON.stringify({
    order: topicOrder,
    visible: [...visibleTopics],
    custom: [...customTopics],
    deleted
  }));
  topicChangesSaved = true;
  renderTopicTabs();
  render(filteredItems());
  closeTopicEditor();
});

searchInput.addEventListener("input", () => {
  visibleLimit = 20;
  render(filteredItems());
});

feedList.addEventListener("click", event => {
  const bookmark = event.target.closest(".bookmark");
  if (!bookmark) return;
  const active = bookmark.classList.toggle("active");
  bookmark.setAttribute("aria-pressed", String(active));
  const id = bookmark.dataset.id;
  const saved = getSavedIds();
  setSavedIds(active ? [...new Set([...saved, id])] : saved.filter(savedId => savedId !== id));
});

document.querySelectorAll(".bottom-item").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".bottom-item").forEach(current => current.classList.remove("active"));
    button.classList.add("active");
  });
});

document.querySelector(".load-more").addEventListener("click", () => {
  visibleLimit += 20;
  render(filteredItems());
});

const savedViewButton = document.querySelector(".bottom-item[data-view='saved']");
savedViewButton.addEventListener("click", () => {
  const savedIds = getSavedIds();
  render(items.filter(item => savedIds.includes(item.id)));
});

const sortButton = document.querySelector(".sort-button");
sortButton.addEventListener("click", () => {
  sortDirection = sortDirection === "desc" ? "asc" : "desc";
  sortButton.innerHTML = sortDirection === "desc"
    ? "최신순 <span aria-hidden='true'>⌄</span>"
    : "오래된순 <span aria-hidden='true'>⌄</span>";
  render(filteredItems());
});

loadNews();
