// Stories are shared through Firestore and shown for 24 hours.
const storyCreateModal = document.getElementById("storyCreateModal");
const storyViewerModal = document.getElementById("storyViewerModal");
const storyViewer = document.getElementById("storyViewer");
let cloudStories = [];
let storyImageData = "";
let currentStoryUid = "";
let currentStoryIndex = 0;

function storyExpiryMillis(value) {
  if (value?.toMillis) return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return Number(value) || 0;
}

function storyImage(value) {
  return typeof value === "string" && /^data:image\/(?:jpeg|png|webp);base64,/i.test(value) ? value : "";
}

function storyGroups() {
  const byUser = new Map();
  cloudStories.filter(story => storyExpiryMillis(story.expiresAt) > Date.now()).forEach(story => {
    if (!byUser.has(story.uid)) byUser.set(story.uid, []);
    byUser.get(story.uid).push(story);
  });
  return [...byUser.entries()]
    .map(([uid, stories]) => ({ uid, stories: stories.sort((a, b) => storyExpiryMillis(a.createdAt) - storyExpiryMillis(b.createdAt)) }))
    .sort((a, b) => storyExpiryMillis(b.stories.at(-1)?.createdAt) - storyExpiryMillis(a.stories.at(-1)?.createdAt));
}

function storyAvatar(story) {
  const initial = escapeHTML((story.user || "U").trim().slice(0, 1).toUpperCase() || "U");
  return `<span class="avatar" style="background:linear-gradient(135deg,#8d5df2,#68c7ff)">${initial}</span>`;
}

function renderStories() {
  const container = document.getElementById("stories");
  if (!container) return;
  const me = auth.currentUser;
  const groups = storyGroups();
  const mine = me ? groups.find(group => group.uid === me.uid) : null;
  const others = groups.filter(group => group.uid !== me?.uid);
  container.innerHTML = `<button class="story story-add" id="addStory" type="button"><span class="story-ring seen"><span class="avatar">+</span></span><span class="story-name">Добавить историю</span></button>` +
    (mine ? `<button class="story" type="button" data-story-user="${escapeHTML(mine.uid)}"><span class="story-ring">${storyAvatar(mine.stories[0])}</span><span class="story-name">Моя история</span></button>` : "") +
    others.map(group => {
      const first = group.stories[0];
      return `<button class="story" type="button" data-story-user="${escapeHTML(group.uid)}"><span class="story-ring">${storyAvatar(first)}${group.stories.length > 1 ? `<i class="story-count">${group.stories.length}</i>` : ""}</span><span class="story-name">${escapeHTML(first.user || first.handle || "Пользователь")}</span></button>`;
    }).join("");
  const addButton = document.getElementById("addStory");
  if (addButton) addButton.onclick = openStoryComposer;
  container.querySelectorAll("[data-story-user]").forEach(button => button.onclick = () => openStoryViewer(button.dataset.storyUser));
}

function openStoryComposer() {
  if (!auth.currentUser) {
    showAuth();
    authError.textContent = "Войдите, чтобы добавить историю.";
    return;
  }
  storyCreateModal.classList.add("open");
}

function closeStoryComposer() {
  storyCreateModal.classList.remove("open");
  storyImageData = "";
  document.getElementById("storyImageInput").value = "";
  document.getElementById("storyText").value = "";
  document.getElementById("storyComposePreview").innerHTML = "";
  document.getElementById("storyUploadText").textContent = "Добавить фото";
}

function closeStoryViewer() {
  storyViewerModal.classList.remove("open");
  currentStoryUid = "";
}

function openStoryViewer(uid) {
  if (!storyGroups().some(group => group.uid === uid)) return;
  currentStoryUid = uid;
  currentStoryIndex = 0;
  storyViewerModal.classList.add("open");
  renderStoryViewer();
}

function renderStoryViewer() {
  const group = storyGroups().find(item => item.uid === currentStoryUid);
  if (!group) {
    closeStoryViewer();
    return;
  }
  currentStoryIndex = Math.min(currentStoryIndex, group.stories.length - 1);
  const story = group.stories[currentStoryIndex];
  const media = storyImage(story.mediaData);
  storyViewer.innerHTML = `<div class="story-progress">${group.stories.map((_, index) => `<i class="${index <= currentStoryIndex ? "done" : ""}"></i>`).join("")}</div><header class="story-view-head">${storyAvatar(story)}<div><b>${escapeHTML(story.user || "Пользователь")}</b><small>${escapeHTML(story.handle ? "@" + story.handle : "Fudik Social")}</small></div><button type="button" class="story-view-close" data-story-close aria-label="Закрыть">×</button></header><div class="story-view-media">${media ? `<img src="${escapeHTML(media)}" alt="История пользователя">` : `<div class="story-text-card">${escapeHTML(story.text || "")}</div>`}${media && story.text ? `<div class="story-caption">${escapeHTML(story.text)}</div>` : ""}</div><footer class="story-view-controls"><button type="button" data-story-prev ${currentStoryIndex === 0 ? "disabled" : ""}>Назад</button><span>${currentStoryIndex + 1} / ${group.stories.length}</span><button type="button" data-story-next>Далее</button></footer>`;
  storyViewer.querySelector("[data-story-close]").onclick = closeStoryViewer;
  storyViewer.querySelector("[data-story-prev]").onclick = () => {
    if (currentStoryIndex > 0) {
      currentStoryIndex--;
      renderStoryViewer();
    }
  };
  storyViewer.querySelector("[data-story-next]").onclick = () => {
    if (currentStoryIndex + 1 < group.stories.length) {
      currentStoryIndex++;
      renderStoryViewer();
      return;
    }
    const groups = storyGroups();
    const position = groups.findIndex(item => item.uid === currentStoryUid);
    if (position >= 0 && groups[position + 1]) {
      currentStoryUid = groups[position + 1].uid;
      currentStoryIndex = 0;
      renderStoryViewer();
    } else closeStoryViewer();
  };
}

async function compressStoryImage(file) {
  if (!file || !file.type.startsWith("image/")) throw new Error("Выберите изображение.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Не удалось открыть изображение."));
      image.src = objectUrl;
    });
    let scale = Math.min(1, 1080 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.7, 0.58, 0.48]) {
        const data = canvas.toDataURL("image/jpeg", quality);
        if (data.length <= 720000) return data;
      }
      scale *= 0.78;
    }
    throw new Error("Изображение слишком большое. Попробуйте выбрать фото поменьше.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

document.getElementById("closeStoryCreate").onclick = closeStoryComposer;
storyCreateModal.onclick = event => { if (event.target === storyCreateModal) closeStoryComposer(); };
storyViewerModal.onclick = event => { if (event.target === storyViewerModal) closeStoryViewer(); };
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeStoryViewer();
    closeStoryComposer();
  }
  if (!storyViewerModal.classList.contains("open")) return;
  if (event.key === "ArrowRight") storyViewer.querySelector("[data-story-next]")?.click();
  if (event.key === "ArrowLeft") storyViewer.querySelector("[data-story-prev]")?.click();
});

document.getElementById("storyImageInput").onchange = async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    storyImageData = await compressStoryImage(file);
    document.getElementById("storyComposePreview").innerHTML = `<img src="${escapeHTML(storyImageData)}" alt="Предпросмотр истории">`;
    document.getElementById("storyUploadText").textContent = "Фото добавлено";
  } catch (error) {
    storyImageData = "";
    toast(error.message);
    event.target.value = "";
  }
};

document.getElementById("publishStory").onclick = async () => {
  const user = auth.currentUser;
  if (!user) {
    showAuth();
    authError.textContent = "Войдите, чтобы добавить историю.";
    return;
  }
  const text = document.getElementById("storyText").value.trim();
  if (!text && !storyImageData) {
    toast("Добавьте фото или текст истории.");
    return;
  }
  const button = document.getElementById("publishStory");
  button.disabled = true;
  try {
    const profileSnap = await db.collection("users").doc(user.uid).get();
    const profile = profileSnap.data() || {};
    const name = profile.displayName || user.displayName || user.email.split("@")[0];
    const handle = profile.handle || name.toLowerCase().replace(/[^a-z0-9_]/g, "") || user.email.split("@")[0].toLowerCase();
    await db.collection("stories").add({
      uid: user.uid,
      user: name,
      handle,
      text,
      mediaData: storyImageData,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      expiresAt: firebase.firestore.Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000))
    });
    closeStoryComposer();
    toast("История опубликована и будет видна 24 часа.");
  } catch (error) {
    toast("Не удалось опубликовать историю: " + error.message);
  } finally {
    button.disabled = false;
  }
};

db.collection("stories").where("expiresAt", ">", firebase.firestore.Timestamp.now()).onSnapshot(snapshot => {
  cloudStories = snapshot.docs
    .map(doc => ({ id: doc.id, ...doc.data() }))
    .filter(story => story.uid && storyExpiryMillis(story.expiresAt) > Date.now());
  renderStories();
  if (storyViewerModal.classList.contains("open")) renderStoryViewer();
}, error => {
  console.warn("Firestore stories:", error);
  const container = document.getElementById("stories");
  if (container && !cloudStories.length) container.dataset.error = "Не удалось загрузить истории. Проверьте правила доступа Firestore.";
});

setInterval(() => {
  cloudStories = cloudStories.filter(story => storyExpiryMillis(story.expiresAt) > Date.now());
  renderStories();
  if (storyViewerModal.classList.contains("open")) renderStoryViewer();
}, 15000);
auth.onAuthStateChanged(() => renderStories());
renderStories();
