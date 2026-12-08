// Keep the home page tied to the signed-in Firebase account instead of demo identity.
let homeProfileData = {};
let homeProfileUnsubscribe = null;

function renderHomeProfile() {
  const user = auth.currentUser;
  const name = user
    ? homeProfileData.displayName || user.displayName || user.email?.split("@")[0] || "Пользователь"
    : "Гость";
  const handle = user
    ? homeProfileData.handle || user.email?.split("@")[0] || "user"
    : "Войдите, чтобы начать";
  const initial = escapeHTML(name.trim().slice(0, 1).toUpperCase() || "U");
  const image = typeof homeProfileData.avatarData === "string" && /^data:image\/(?:jpeg|png|webp);base64,/i.test(homeProfileData.avatarData)
    ? homeProfileData.avatarData
    : "";
  const avatarMarkup = image
    ? `<img src="${escapeHTML(image)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`
    : initial;

  const sidebarAvatar = document.getElementById("sidebarAvatar");
  if (sidebarAvatar) sidebarAvatar.innerHTML = avatarMarkup;
  const sidebarName = document.getElementById("sidebarName");
  if (sidebarName) sidebarName.textContent = name;
  const sidebarHandle = document.getElementById("sidebarHandle");
  if (sidebarHandle) sidebarHandle.textContent = user ? "@" + handle : handle;

  const topAvatar = document.getElementById("topAvatar");
  if (topAvatar) topAvatar.innerHTML = avatarMarkup;

  const greeting = document.getElementById("homeGreeting") || document.querySelector(".welcome-row h1");
  if (greeting) greeting.innerHTML = user
    ? `Привет, ${escapeHTML(name)} <span>✦</span>`
    : `Добро пожаловать в Fudik Social <span>✦</span>`;
  const subtitle = document.getElementById("homeSubtitle") || document.querySelector(".welcome-row .muted");
  if (subtitle) subtitle.textContent = user
    ? "Смотри, что нового в ленте."
    : "Войди, чтобы публиковать и общаться с авторами.";

  const eyebrow = document.getElementById("homeEyebrow");
  if (eyebrow) eyebrow.textContent = user ? "ТВОЯ ЛЕНТА" : "FUDIK SOCIAL";

  const card = document.getElementById("homeProfileCard");
  if (card) {
    card.innerHTML = user
      ? `<div class="profile-card-top"><div class="avatar avatar-me big">${avatarMarkup}</div><div><b>${escapeHTML(name)}</b><small>@${escapeHTML(handle)}</small></div><button class="text-button" id="homeProfileAction" type="button">Профиль</button></div>${homeProfileData.bio ? `<p class="muted home-profile-bio">${escapeHTML(homeProfileData.bio)}</p>` : ""}`
      : `<div class="profile-card-top"><div class="avatar avatar-me big">?</div><div><b>Гость</b><small>Нет активного профиля</small></div></div><p class="muted home-profile-bio">Войди или зарегистрируйся, чтобы создать свой профиль.</p><button class="publish-btn" id="homeProfileAction" type="button">Войти / регистрация</button>`;
    const action = document.getElementById("homeProfileAction");
    if (action) action.onclick = user ? () => setPage("profile") : showAuth;
  }

  const miniUser = document.querySelector(".mini-user");
  if (miniUser) {
    miniUser.style.cursor = user ? "default" : "pointer";
    miniUser.onclick = user ? null : showAuth;
  }
}

auth.onAuthStateChanged(user => {
  if (homeProfileUnsubscribe) homeProfileUnsubscribe();
  homeProfileData = {};
  renderHomeProfile();
  if (!user) return;

  homeProfileUnsubscribe = db.collection("users").doc(user.uid).onSnapshot(snapshot => {
    homeProfileData = snapshot.exists ? snapshot.data() : {};
    renderHomeProfile();
  }, error => console.warn("Home profile:", error));
});

const setPageWithHomeProfile = window.setPage;
if (typeof setPageWithHomeProfile === "function") {
  window.setPage = function (page) {
    setPageWithHomeProfile(page);
    if (page === "home") renderHomeProfile();
  };
}

renderHomeProfile();
