# Turning on cloud sync (Firebase)

Rounds logged on the site save in the browser until this is set up. After it, you and Nailah sign in on the Log a round page and rounds sync across every device. Saves still work with no signal: they are kept on the phone and sent when it's back online.

## 1. Create the project (console.firebase.google.com)
1. **Create a project** (any name, e.g. `golfsim`). Google Analytics is not needed.
2. **Build → Firestore Database → Create database.** Start in **production mode**, pick a location near you (e.g. `us-east1`).
3. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable.** Leave "Email link" off.
4. **Authentication → Users → Add user** for yourself and for Nailah (email + password). There is no sign-up on the site, so only people you add here can sign in.
5. **Authentication → Settings → Authorized domains → Add domain:** `marlondridley.github.io`.

## 2. Set the access rules
**Firestore Database → Rules:** paste the contents of `firestore.rules`, replace the two emails with the ones you added in step 1.4, and **Publish**.

## 3. Connect the site
**Project settings (gear) → General → Your apps → Web (`</>`) → Register app** (no hosting needed). Copy the `firebaseConfig` object it shows into `firebase-config.js` in place of `null`, commit, and push. (Or send it to Claude to do.)

These config values are designed to be public. What protects the data is the rules in step 2 plus sign-in.
