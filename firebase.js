// Firebase config from Firebase Console (Fudik Social)
const firebaseConfig = {
  apiKey: "AIzaSyA1hTnzoyL-GV64QwvY5QVIiWFKFgUFPFE",
  authDomain: "fudik-social.firebaseapp.com",
  projectId: "fudik-social",
  storageBucket: "fudik-social.firebasestorage.app",
  messagingSenderId: "206132343680",
  appId: "1:206132343680:web:af08db9005a37cd6808765",
  measurementId: "G-YTTF4ZQMNL"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
let registerMode = false;
const authModal = document.getElementById("authModal");
const authOpen = document.getElementById("authOpen");
const authClose = document.getElementById("authClose");
const authSubmit = document.getElementById("authSubmit");
const authSwitch = document.getElementById("authSwitch");
const authTitle = document.getElementById("authTitle");
const authError = document.getElementById("authError");
const authName = document.getElementById("authName");

function showAuth(){ authModal.classList.add("open"); authError.textContent=""; }
function setAuthMode(){
  authTitle.textContent = registerMode ? "Регистрация Fudik Social" : "Войти в Fudik Social";
  authSubmit.textContent = registerMode ? "Создать аккаунт" : "Войти";
  authSwitch.textContent = registerMode ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Зарегистрироваться";
  authName.style.display = registerMode ? "block" : "none";
}
authOpen.onclick=()=>auth.currentUser ? auth.signOut() : showAuth();
authClose.onclick=()=>authModal.classList.remove("open");
authSwitch.onclick=()=>{registerMode=!registerMode;setAuthMode();authError.textContent="";};
setAuthMode();

authSubmit.onclick=async()=>{
  const email=document.getElementById("authEmail").value.trim();
  const password=document.getElementById("authPassword").value;
  const name=authName.value.trim() || email.split("@")[0];
  authError.textContent="";
  try{
    if(registerMode){
      if(name.length<2) throw new Error("Укажи имя пользователя (минимум 2 символа).");
      const cred=await auth.createUserWithEmailAndPassword(email,password);
      await cred.user.updateProfile({displayName:name});
      await db.collection("users").doc(cred.user.uid).set({
        uid:cred.user.uid, displayName:name, email:email,
        handle:name.toLowerCase().replace(/[^a-z0-9_]/g,""),
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
    } else {
      await auth.signInWithEmailAndPassword(email,password);
    }
    authModal.classList.remove("open");
    toast("Ты вошёл в Fudik Social!");
  }catch(e){authError.textContent=e.message;}
};

auth.onAuthStateChanged(user=>{
  authOpen.textContent=user ? "Выйти · "+(user.displayName||user.email) : "Войти / Регистрация";
  document.querySelectorAll("#publishPost,#openCreate,#quickCreate").forEach(b=>{
    if(b) b.title=user?"Создать публикацию":"Для публикации войди в аккаунт";
  });
});

// Create shared text posts. Firebase Storage image uploads are not included on Spark.
document.getElementById("publishPost").onclick=async()=>{
  const user=auth.currentUser;
  if(!user){showAuth();authError.textContent="Войди или зарегистрируйся, чтобы публиковать.";return;}
  const text=document.getElementById("postText").value.trim();
  if(!text&&!uploadedImage){toast("Добавь текст или изображение");return;}
  if(uploadedImage){toast("Фото пока не подключено: Firebase Storage требует Blaze. Опубликуй текстовый пост.");return;}
  try{
    await db.collection("posts").add({
      uid:user.uid, user:user.displayName||user.email.split("@")[0],
      handle:(user.displayName||"user").toLowerCase().replace(/[^a-z0-9_]/g,""),
      text, likes:0, likedBy:[], commentCount:0, createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    closeModal();toast("Публикация сохранена в общей ленте!");
  }catch(e){toast("Ошибка Firestore: "+e.message);}
};

// Real-time cloud feed; each post's comments are stored in its own subcollection.
db.collection("posts").orderBy("createdAt","desc").limit(30).onSnapshot(snapshot=>{
  const cloudPosts=snapshot.docs.map(d=>{const x=d.data();const likedBy=Array.isArray(x.likedBy)?x.likedBy:[];return {
    id:d.id,uid:x.uid||"",user:x.user||"Пользователь",handle:x.handle||"user",letter:(x.user||"U")[0].toUpperCase(),
    color:"",time:x.createdAt?.toDate?x.createdAt.toDate().toLocaleString("ru-RU"):"только что",
    text:x.text||"",likes:typeof x.likes==="number"?x.likes:likedBy.length,comments:[],commentCount:x.commentCount||0,liked:!!(auth.currentUser&&likedBy.includes(auth.currentUser.uid)),theme:"",symbol:"✦"
  };});
  posts=cloudPosts;renderFeed();
},err=>console.warn("Firestore feed:",err));

// Replace demo-only handlers with Firestore-backed like and comment actions.
bindPosts=function(){
  document.querySelectorAll("[data-like]").forEach(button=>button.onclick=async()=>{
    const user=auth.currentUser;if(!user){showAuth();authError.textContent="Войди, чтобы ставить лайки.";return;}
    const ref=db.collection("posts").doc(String(button.dataset.like));
    try{
      await db.runTransaction(async tx=>{
        const snap=await tx.get(ref);if(!snap.exists)throw new Error("Публикация не найдена.");
        const data=snap.data();const likedBy=Array.isArray(data.likedBy)?data.likedBy:[];
        const hasLiked=likedBy.includes(user.uid);
        const next=hasLiked?likedBy.filter(id=>id!==user.uid):likedBy.concat(user.uid);
        tx.update(ref,{likedBy:next,likes:next.length});
      });
    }catch(e){toast("Не удалось поставить лайк: "+e.message);}
  });
  document.querySelectorAll("[data-form]").forEach(form=>form.onsubmit=async e=>{
    e.preventDefault();const user=auth.currentUser;if(!user){showAuth();authError.textContent="Войди, чтобы комментировать.";return;}
    const input=form.querySelector("input");const text=input.value.trim();if(!text)return;
    const postId=String(form.dataset.form);const postRef=db.collection("posts").doc(postId);
    try{
      await postRef.collection("comments").add({uid:user.uid,user:user.displayName||user.email.split("@")[0],text,createdAt:firebase.firestore.FieldValue.serverTimestamp()});
      await postRef.update({commentCount:firebase.firestore.FieldValue.increment(1)});
      input.value="";toast("Комментарий опубликован!");await showCloudComments(postId,form.closest(".post"));
    }catch(err){toast("Ошибка комментария: "+err.message);}
  });
  document.querySelectorAll("[data-comment]").forEach(button=>button.onclick=()=>showCloudComments(String(button.dataset.comment),button.closest(".post")));
  document.querySelectorAll("[data-share]").forEach(button=>button.onclick=()=>{navigator.clipboard?.writeText(location.href);toast("Ссылка скопирована")});
  document.querySelectorAll("[data-save]").forEach(button=>button.onclick=()=>toast("Сохранение в закладки появится позже"));
};

async function showCloudComments(postId,article){
  if(!article)return;
  let panel=article.querySelector(".cloud-comments");
  if(!panel){panel=document.createElement("div");panel.className="cloud-comments";panel.style.cssText="padding:10px 0;font-size:13px;";const form=article.querySelector(".comment-form");form?.before(panel);}
  panel.textContent="Загружаю комментарии…";
  try{
    const snap=await db.collection("posts").doc(postId).collection("comments").orderBy("createdAt","asc").limit(50).get();
    if(!snap.size){panel.textContent="Пока нет комментариев.";return;}
    panel.innerHTML=snap.docs.map(doc=>{const c=doc.data();return `<div style="padding:6px 0"><b>${escapeHTML(c.user||"Пользователь")}</b> ${escapeHTML(c.text||"")}</div>`;}).join("");
  }catch(e){panel.textContent="Не удалось загрузить комментарии: "+e.message;}
}


// Real user discovery + cloud follow relationships (Firebase v3 additions)
let discoveredUsers = [];
let myFollowing = new Set();

auth.onAuthStateChanged(async user=>{
  if(user){
    try{
      const snap=await db.collection("users").doc(user.uid).get();
      const profile=snap.data()||{};
      const name=profile.displayName||user.displayName||user.email.split("@")[0];
      document.querySelectorAll(".mini-user b,.profile-card-top b").forEach(el=>el.textContent=name);
      document.querySelectorAll(".mini-user small,.profile-card-top small").forEach(el=>el.textContent="@"+(profile.handle||name.toLowerCase().replace(/[^a-z0-9_]/g,"")));
      const followSnap=await db.collection("users").doc(user.uid).collection("following").get();
      myFollowing=new Set(followSnap.docs.map(d=>d.id));
    }catch(e){console.warn("Profile/follow load:",e);}
  }else myFollowing=new Set();
  renderCloudPeople();
});

db.collection("users").limit(50).onSnapshot(snap=>{
  discoveredUsers=snap.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>u.uid!==auth.currentUser?.uid);
  renderCloudPeople();
},err=>console.warn("User discovery:",err));

function renderCloudPeople(){
  const target=document.getElementById("suggestions");
  if(!target)return;
  if(!discoveredUsers.length){
    target.innerHTML="<p class='muted' style='padding:10px'>Здесь появятся реальные пользователи Fudik Social, когда они зарегистрируются.</p>";
    return;
  }
  target.innerHTML=discoveredUsers.map(u=>{
    const name=escapeHTML(u.displayName||u.handle||"Пользователь");
    const handle=escapeHTML(u.handle||"user");
    const following=myFollowing.has(u.uid);
    return `<div class="suggestion"><div class="avatar" style="background:linear-gradient(135deg,#8d5df2,#68c7ff)">${name.slice(0,1).toUpperCase()}</div><div class="suggestion-info"><b>${name}</b><small>@${handle}</small></div><button class="follow-btn ${following?"following":""}" data-cloud-follow="${u.uid}">${following?"Вы читаете":"Подписаться"}</button></div>`;
  }).join("");
  target.querySelectorAll("[data-cloud-follow]").forEach(btn=>btn.onclick=async()=>{
    const user=auth.currentUser;if(!user){showAuth();authError.textContent="Войди, чтобы подписываться.";return;}
    const targetUid=btn.dataset.cloudFollow;if(targetUid===user.uid)return;
    const ref=db.collection("users").doc(user.uid).collection("following").doc(targetUid);
    try{
      if(myFollowing.has(targetUid)){await ref.delete();myFollowing.delete(targetUid);}
      else{await ref.set({uid:targetUid,createdAt:firebase.firestore.FieldValue.serverTimestamp()});myFollowing.add(targetUid);}
      renderCloudPeople();toast(myFollowing.has(targetUid)?"Подписка оформлена":"Ты отписался");
    }catch(e){toast("Ошибка подписки: "+e.message);}
  });
}

// Show signed-in user's real profile and cloud posts.
const originalSetPage=window.setPage;
if(typeof originalSetPage==="function"){
  window.setPage=function(p){
    originalSetPage(p);
    if(p==="profile") renderOwnCloudProfile();
  };
}
async function renderOwnCloudProfile(){
  const user=auth.currentUser, area=document.getElementById("pageContent");
  if(!area)return;
  if(!user){area.innerHTML="<h1>Профиль</h1><p class='muted'>Войди в аккаунт, чтобы открыть свой профиль.</p>";return;}
  const name=escapeHTML(user.displayName||user.email.split("@")[0]);
  const handle=name.toLowerCase().replace(/[^a-z0-9_]/g,"");
  area.innerHTML=`<div class="profile-page-cover" id="myBanner" style="background-size:cover;background-position:center"></div><div class="profile-page-info"><div class="avatar avatar-me big" id="myAvatar" style="overflow:hidden">${name.slice(0,1).toUpperCase()}</div><div class="profile-media-tools"><button class="tool-btn" id="changeAvatar">📷 Поставить аватарку</button><button class="tool-btn" id="changeBanner">🖼️ Поставить банер</button><input type="file" id="avatarFile" accept="image/*" hidden><input type="file" id="bannerFile" accept="image/*" hidden></div><h2>${name}</h2><p>@${handle}</p><p id="myProfileBio">Профиль Fudik Social</p><button class="create-btn" id="editCloudProfile" style="margin:12px 0">✎ Редактировать профиль</button><div class="stats"><div><b id="myPostCount">…</b><small>Публикации</small></div><div><b>—</b><small>Подписчики</small></div><div><b id="myFollowingCount">…</b><small>Подписки</small></div></div><h2>Мои публикации</h2><div id="myCloudPosts"></div></div>`;
  try{
    const [postsSnap,followSnap]=await Promise.all([
      db.collection("posts").where("uid","==",user.uid).get(),
      db.collection("users").doc(user.uid).collection("following").get()
    ]);
    document.getElementById("myPostCount").textContent=postsSnap.size;
    const profileDoc=await db.collection("users").doc(user.uid).get();
    const profileData=profileDoc.data()||{};
    document.getElementById("myProfileBio").textContent=profileData.bio||"Добавь описание о себе";
    if(profileData.avatarData)document.getElementById("myAvatar").innerHTML=`<img src="${profileData.avatarData}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
    if(profileData.bannerData)document.getElementById("myBanner").style.backgroundImage=`url("${profileData.bannerData}")`;
    const saveProfileImage=async(file,field,maxWidth)=>{
      if(!file)return;
      if(!file.type.startsWith("image/")){toast("Выбери файл изображения");return;}
      const img=new Image();img.onload=async()=>{
        const canvas=document.createElement("canvas"),scale=Math.min(1,maxWidth/img.width);
        canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
        canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
        let data=canvas.toDataURL("image/jpeg",0.78);
        if(data.length>650000)data=canvas.toDataURL("image/jpeg",0.55);
        if(data.length>850000){toast("Изображение слишком большое. Выбери другое.");return;}
        try{
          await db.collection("users").doc(user.uid).set({[field]:data},{merge:true});
          toast(field==="avatarData"?"Аватарка сохранена!":"Банер сохранён!");
          renderOwnCloudProfile();
        }catch(err){toast("Не удалось сохранить изображение: "+err.message+" (проверь Firestore Rules)");}
      };
      img.onerror=()=>toast("Не удалось прочитать изображение");
      img.src=URL.createObjectURL(file);
    };
    document.getElementById("changeAvatar").onclick=()=>document.getElementById("avatarFile").click();
    document.getElementById("changeBanner").onclick=()=>document.getElementById("bannerFile").click();
    document.getElementById("avatarFile").onchange=e=>saveProfileImage(e.target.files[0],"avatarData",400);
    document.getElementById("bannerFile").onchange=e=>saveProfileImage(e.target.files[0],"bannerData",1200);
    document.getElementById("editCloudProfile").onclick=async()=>{
      const current=profileDoc.data()||{};
      const newName=prompt("Имя профиля:",current.displayName||user.displayName||"");
      if(newName===null)return;
      const newHandle=prompt("Ник (без @):",current.handle||newName.toLowerCase().replace(/[^a-z0-9_]/g,""));
      if(newHandle===null)return;
      const newBio=prompt("О себе:",current.bio||"");
      if(newBio===null)return;
      const profile={displayName:newName.trim().slice(0,40)||"Пользователь",handle:newHandle.trim().replace(/^@/,"").toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,24)||"user",bio:newBio.trim().slice(0,160)};
      try{
        await db.collection("users").doc(user.uid).set(profile,{merge:true});
        await user.updateProfile({displayName:profile.displayName});
        toast("Профиль обновлён!");
        renderOwnCloudProfile();
      }catch(err){toast("Не удалось сохранить: "+err.message);}
    };
    document.getElementById("myFollowingCount").textContent=followSnap.size;
    const sorted=postsSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    document.getElementById("myCloudPosts").innerHTML=sorted.map(p=>`<article class="post" style="padding:18px;margin:12px 0"><b>${escapeHTML(p.user||name)}</b><p>${escapeHTML(p.text||"")}</p><small>♥ ${p.likes||0} · 💬 ${p.commentCount||0}</small></article>`).join("")||"<p class='muted'>Пока нет публикаций. Создай первый пост!</p>";
  }catch(e){document.getElementById("myCloudPosts").textContent="Не удалось загрузить профиль: "+e.message;}
}


// Search Firebase users and open a public profile.
window.searchCloudUsers=async function(query=""){
 const box=document.getElementById("searchResults");if(!box)return;
 const q=String(query||"").trim().toLowerCase();
 try{
  const snap=await db.collection("users").limit(100).get();
  const list=snap.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>{
   if(auth.currentUser&&u.uid===auth.currentUser.uid)return false;
   return !q||String(u.displayName||"").toLowerCase().includes(q)||String(u.handle||"").toLowerCase().includes(q.replace(/^@/,""));
  });
  box.innerHTML=list.map(u=>`<div class="suggestion" style="padding:14px;border-bottom:1px solid var(--line)"><div class="avatar" style="background:linear-gradient(135deg,#8d5df2,#68c7ff)">${escapeHTML((u.displayName||"U").slice(0,1).toUpperCase())}</div><div class="suggestion-info"><b>${escapeHTML(u.displayName||"Пользователь")}</b><small>@${escapeHTML(u.handle||"user")}</small></div><button class="follow-btn" data-open-user="${u.uid}">Профиль</button></div>`).join("")||"<p class='muted'>Пользователей не найдено.</p>";
  box.querySelectorAll("[data-open-user]").forEach(b=>b.onclick=()=>openCloudUserProfile(b.dataset.openUser));
 }catch(e){box.textContent="Ошибка поиска: "+e.message;}
};
window.openCloudUserProfile=async function(uid){
 const area=document.getElementById("pageContent");if(!area)return;
 try{
  const doc=await db.collection("users").doc(uid).get();if(!doc.exists){toast("Профиль не найден");return;}
  const u=doc.data(),me=auth.currentUser;
  const followRef=me?db.collection("users").doc(me.uid).collection("following").doc(uid):null;
  let following=me&&me.uid!==uid&&(await followRef.get()).exists;
  const postsSnap=await db.collection("posts").where("uid","==",uid).get();
  const postsList=postsSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  area.innerHTML=`<button class="text-button" id="backSearch">← Назад к поиску</button><div class="profile-page-cover" style="${u.bannerData?`background-image:url(\\\"${u.bannerData}\\\");background-size:cover;background-position:center`:""}"></div><div class="profile-page-info"><div class="avatar big" style="overflow:hidden;background:linear-gradient(135deg,#8d5df2,#68c7ff)">${u.avatarData?`<img src="${u.avatarData}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`:escapeHTML((u.displayName||"U").slice(0,1).toUpperCase())}</div><h2>${escapeHTML(u.displayName||"Пользователь")}</h2><p>@${escapeHTML(u.handle||"user")}</p><p>Пользователь Fudik Social</p>${me&&me.uid!==uid?`<button class="create-btn" id="profileFollow">${following?"Отписаться":"Подписаться"}</button>`:""}<div class="stats"><div><b>${postsSnap.size}</b><small>Публикации</small></div><div><b>—</b><small>Подписчики</small></div><div><b>${following?"1":"0"}</b><small>Подписки</small></div></div><h2>Публикации</h2><div id="publicUserPosts">${postsList.map(p=>`<article class="post" style="padding:18px;margin:12px 0"><b>${escapeHTML(p.user||u.displayName||"User")}</b><p>${escapeHTML(p.text||"")}</p><small>♥ ${p.likes||0} · 💬 ${p.commentCount||0}</small></article>`).join("")||"<p class='muted'>Пока нет публикаций.</p>"}</div></div>`;
  document.getElementById("backSearch").onclick=()=>setPage("search");
  const f=document.getElementById("profileFollow");if(f)f.onclick=async()=>{if(following){await followRef.delete();following=false;}else{await followRef.set({uid,createdAt:firebase.firestore.FieldValue.serverTimestamp()});following=true;}f.textContent=following?"Отписаться":"Подписаться";toast(following?"Подписка оформлена":"Ты отписался");};
 }catch(e){toast("Не удалось открыть профиль: "+e.message);}
};
