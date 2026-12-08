Fudik Social + Firebase (real likes and comments)

Included:
- Firebase Email/Password registration and login
- Firestore user profile creation
- Shared real-time text-post feed
- Real likes: stored per post with likedBy UID list; transaction prevents duplicate likes per account
- Real comments: stored in each post's comments subcollection; comments load when the comment icon is clicked
- Comment count stored on the post document

Limitations / setup notes:
- Firebase Storage is not enabled because Firebase Console requested Blaze billing. Post image uploads remain unavailable; text posts work. Story images are resized and compressed in the browser before being stored in Firestore.
- Stories use the `stories` collection and are visible to other visitors for 24 hours. Firestore rules must allow reading stories and must restrict creation to signed-in users writing their own UID.
- Expired stories stop appearing in the app; configure Firestore TTL on `expiresAt` if you also want Firebase to delete their documents automatically.
- Firestore currently appears to have been created in test mode. Test mode is temporary and insecure for a public app. Set proper Security Rules before public deployment. Client code alone cannot enforce access control.
- The likes implementation uses a likedBy array on the post document; suitable for this prototype, but high-like-count posts should use a dedicated likes subcollection/server logic to avoid document-size/contention limits.
- Run through a local web server (e.g. VS Code Live Server), not file://.
- Firebase web config is client-side app config. Never include service-account credentials or private admin keys in frontend code.

Version 3 additions: real user suggestions/discovery, Firestore follow records, and signed-in user's cloud profile/post list. Follow relationships are stored at users/{uid}/following/{otherUid}.
Version 5: own profile editor lets signed-in users edit display name, handle, and short bio. Changes are saved to users/{uid} in Firestore and Firebase Auth displayName.\nVersion 6: profile avatar and banner image upload, resized/compressed client-side and stored as data URLs in the Firestore user document (no Firebase Storage required). Keep images small to stay within Firestore's 1 MiB document limit; this is a prototype workaround, not recommended for a large production social network. Public profiles display saved avatar/banner.\n
