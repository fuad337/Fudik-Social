// The second home tab filters the live Firestore feed by followed accounts.
const originalRenderFeed = window.renderFeed;
let socialFeedMode = "for-you";
let followingFeedUserUid = "";
let followingFeedUnsubscribe = null;
let followingFeedLoading = false;
let followingFeedError = "";

function updateFeedTabs() {
  document.querySelectorAll(".feed-tabs button").forEach((button, index) => {
    button.classList.toggle("selected", index === (socialFeedMode === "following" ? 1 : 0));
    button.setAttribute("aria-pressed", String(index === (socialFeedMode === "following" ? 1 : 0)));
  });
}

function renderFollowingFeed() {
  const feed = document.getElementById("feed");
  const user = auth.currentUser;
  if (!feed) return;

  if (!user) {
    feed.innerHTML = `<div class="empty-state"><div class="emoji">👋</div><h2>Войди, чтобы увидеть ленту подписок</h2><p>Публикации людей, на которых ты подписан, появятся здесь.</p><button class="publish-btn" id="followingFeedLogin" type="button">Войти</button></div>`;
    document.getElementById("followingFeedLogin").onclick = showAuth;
    return;
  }

  if (followingFeedUserUid !== user.uid || followingFeedLoading) {
    feed.innerHTML = `<div class="empty-state"><p class="muted">Загружаю подписки…</p></div>`;
    return;
  }
  if (followingFeedError) {
    feed.innerHTML = `<div class="empty-state"><h2>Не удалось загрузить подписки</h2><p>${escapeHTML(followingFeedError)}</p></div>`;
    return;
  }

  const followed = typeof myFollowing !== "undefined" ? myFollowing : new Set();
  const visiblePosts = posts.filter(post => post.uid === user.uid || followed.has(post.uid));
  if (!visiblePosts.length) {
    feed.innerHTML = `<div class="empty-state"><div class="emoji">✦</div><h2>Пока нет публикаций</h2><p>Подпишись на людей — их новые посты появятся здесь.</p><button class="text-button" id="findPeopleForFeed" type="button">Найти людей →</button></div>`;
    document.getElementById("findPeopleForFeed").onclick = () => setPage("search");
    return;
  }
  originalRenderFeed(visiblePosts);
}

function renderSocialFeed(list = posts) {
  updateFeedTabs();
  if (socialFeedMode === "following") renderFollowingFeed();
  else originalRenderFeed(list);
}

window.renderFeed = renderSocialFeed;

document.addEventListener("click", event => {
  const tab = event.target.closest(".feed-tabs button");
  if (!tab) return;
  const tabs = [...tab.parentElement.querySelectorAll("button")];
  socialFeedMode = tabs.indexOf(tab) === 1 ? "following" : "for-you";
  renderSocialFeed();
});

const originalRenderCloudPeople = window.renderCloudPeople;
if (typeof originalRenderCloudPeople === "function") {
  window.renderCloudPeople = function (...args) {
    const result = originalRenderCloudPeople.apply(this, args);
    if (socialFeedMode === "following") renderFollowingFeed();
    return result;
  };
}

auth.onAuthStateChanged(user => {
  if (followingFeedUnsubscribe) followingFeedUnsubscribe();
  followingFeedError = "";
  if (!user) {
    followingFeedUserUid = "";
    followingFeedLoading = false;
    if (typeof myFollowing !== "undefined") myFollowing = new Set();
    if (socialFeedMode === "following") renderFollowingFeed();
    return;
  }

  followingFeedUserUid = user.uid;
  followingFeedLoading = true;
  if (socialFeedMode === "following") renderFollowingFeed();
  followingFeedUnsubscribe = db.collection("users").doc(user.uid).collection("following").onSnapshot(snapshot => {
    myFollowing = new Set(snapshot.docs.map(doc => doc.id));
    followingFeedLoading = false;
    if (typeof window.renderCloudPeople === "function") window.renderCloudPeople();
    if (socialFeedMode === "following") renderFollowingFeed();
  }, error => {
    followingFeedLoading = false;
    followingFeedError = error.message || "Проверь правила доступа Firestore.";
    if (socialFeedMode === "following") renderFollowingFeed();
  });
});

renderSocialFeed();
