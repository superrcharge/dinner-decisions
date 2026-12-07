// Shows the "Everyone has voted" notification when Dinner Decisions is not
// open. A browser only lets a small worker like this one receive a
// notification, and only from the top of the site, which is why this file
// sits beside index.html. It does nothing else: it handles no page requests
// and keeps nothing.
//
// It is registered only on a phone where whoever runs Manage has turned the
// notification on (index.html, "everyone-has-voted notifications").
//
// The settings below are the same public ones as FIREBASE_CONFIG in
// index.html; they name the project and are not a secret. A test checks the
// two stay the same.

importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDRLyhSWxemxkjqDgoTUCAOyvhNYy890Wc",
  projectId: "dinner-decisions-6af97",
  messagingSenderId: "43719856083",
  appId: "1:43719856083:web:364169a2206338ccc3a926"
});

// Cloud Messaging shows the notification the server sent, and a tap on it
// opens the app at the address the server gave.
firebase.messaging();
