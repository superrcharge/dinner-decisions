// "Notify me when everyone has voted" inside the store apps. The page asks
// the phone's own Cloud Messaging for a notification address (the
// FirebaseMessaging plugin), which only works when several files in android/
// and ios/ agree with the page and with each other. Nothing here builds an
// app; it reads the files a build would use.
//
//   node --test tests/app-notify.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (f) => readFileSync(f, "utf8");
const page = read("index.html");
const pageSetting = (key) => (page.match(new RegExp(key + ': "([^"]+)"')) || [])[1];
const plistValue = (xml, key) => (xml.match(new RegExp("<key>" + key + "</key>\\s*<string>([^<]*)</string>")) || [])[1];

test("both apps carry the phone's own Cloud Messaging", () => {
  assert.match(read("android/capacitor.settings.gradle"), /@capacitor-firebase\/messaging\/android/);
  assert.match(read("android/app/capacitor.build.gradle"), /capacitor-firebase-messaging/);
  assert.match(read("ios/App/CapApp-SPM/Package.swift"), /CapacitorFirebaseMessaging/);
  // The page reaches it by this name.
  assert.match(page, /nativePlugin\("FirebaseMessaging"\)/);
});

test("the Android app's Firebase settings name this app and the page's project", () => {
  const g = JSON.parse(read("android/app/google-services.json"));
  assert.equal(g.project_info.project_id, pageSetting("projectId"));
  assert.equal(g.project_info.project_number, pageSetting("messagingSenderId"));
  assert.equal(g.client.length, 1);
  const [client] = g.client;
  assert.equal(client.client_info.android_client_info.package_name, "app.dinnerdecisions");
  assert.match(client.client_info.mobilesdk_app_id, new RegExp("^1:" + pageSetting("messagingSenderId") + ":android:[0-9a-f]+$"));
  assert.match(client.api_key[0].current_key, /^AIza[\w-]{35}$/);
  // The build applies them, and the app id is the one they were made for.
  const gradle = read("android/app/build.gradle");
  assert.match(gradle, /applicationId "app\.dinnerdecisions"/);
  assert.match(gradle, /apply plugin: 'com\.google\.gms\.google-services'/);
  assert.match(read("android/build.gradle"), /com\.google\.gms:google-services:/);
});

test("the iPhone app's Firebase settings name this app and the page's project, and are in the build", () => {
  const plist = read("ios/App/App/GoogleService-Info.plist");
  assert.equal(plistValue(plist, "BUNDLE_ID"), "app.dinnerdecisions");
  assert.equal(plistValue(plist, "PROJECT_ID"), pageSetting("projectId"));
  assert.equal(plistValue(plist, "GCM_SENDER_ID"), pageSetting("messagingSenderId"));
  assert.match(plistValue(plist, "GOOGLE_APP_ID"), new RegExp("^1:" + pageSetting("messagingSenderId") + ":ios:[0-9a-f]+$"));
  // A file beside the others is not enough: Xcode copies into the app only
  // what its project lists under Resources.
  const project = read("ios/App/App.xcodeproj/project.pbxproj");
  const resources = project.slice(project.indexOf("/* Begin PBXResourcesBuildPhase section */"), project.indexOf("/* End PBXResourcesBuildPhase section */"));
  assert.match(resources, /GoogleService-Info\.plist in Resources/);
  assert.match(project, /PRODUCT_BUNDLE_IDENTIFIER = app\.dinnerdecisions;/);
});

test("the Android notification uses the app's icon, color and the channel the page makes", () => {
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  const meta = (name) => {
    const m = manifest.match(new RegExp('<meta-data android:name="' + name.replace(/\./g, "\\.") + '" android:(resource|value)="([^"]+)"'));
    assert.ok(m, name + " is in the manifest");
    return m[2];
  };
  const channel = (page.match(/channel: \{\s*id: "([^"]+)",\s*name: "([^"]+)"/) || []);
  assert.equal(channel[2], "Everyone has voted");
  assert.equal(meta("com.google.firebase.messaging.default_notification_channel_id"), channel[1]);
  // The icon and the color exist, and the color is the reminders' green.
  assert.equal(meta("com.google.firebase.messaging.default_notification_icon"), "@drawable/ic_stat_notify");
  assert.ok(existsSync("android/app/src/main/res/drawable/ic_stat_notify.xml"));
  assert.equal(meta("com.google.firebase.messaging.default_notification_color"), "@color/notify_accent");
  const green = JSON.parse(read("capacitor.config.json")).plugins.LocalNotifications.iconColor;
  assert.match(read("android/app/src/main/res/values/colors.xml"), new RegExp('<color name="notify_accent">' + green + "</color>"));
});

test("no address is asked for until someone turns the switch on", () => {
  // Left to itself Cloud Messaging registers every phone as soon as the app
  // opens. Both apps tell it not to; the page asks when Turn On is tapped.
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  assert.match(manifest, /<meta-data android:name="firebase_messaging_auto_init_enabled" android:value="false" \/>/);
  assert.match(manifest, /<meta-data android:name="firebase_analytics_collection_enabled" android:value="false" \/>/);
  assert.match(read("ios/App/App/Info.plist"), /<key>FirebaseMessagingAutoInitEnabled<\/key>\s*<false\/>/);
  assert.match(read("ios/App/App/GoogleService-Info.plist"), /<key>IS_ANALYTICS_ENABLED<\/key>\s*<false>/);
});

test("the iPhone app may receive notifications and passes Apple's address to the plugin", () => {
  assert.match(read("ios/App/App/App.entitlements"), /<key>aps-environment<\/key>\s*<string>development<\/string>/);
  const delegate = read("ios/App/App/AppDelegate.swift");
  assert.match(delegate, /didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data\) \{\s*NotificationCenter\.default\.post\(name: \.capacitorDidRegisterForRemoteNotifications, object: deviceToken\)/);
  assert.match(delegate, /didFailToRegisterForRemoteNotificationsWithError error: Error\) \{\s*NotificationCenter\.default\.post\(name: \.capacitorDidFailToRegisterForRemoteNotifications, object: error\)/);
});

test("the iPhone app's privacy manifest declares the notification address", () => {
  // store/apple-privacy.md, the App Store answers and this file say the same.
  const manifest = read("ios/App/App/PrivacyInfo.xcprivacy");
  const types = [...manifest.matchAll(/<string>NSPrivacyCollectedDataType(\w+)<\/string>/g)].map((m) => m[1])
    .filter((t) => !/^Purpose/.test(t));
  assert.deepEqual(types, ["Name", "OtherUserContent", "UserID", "DeviceID"]);
  assert.match(read("store/apple-privacy.md"), /Identifiers: \*\*Device ID\*\*/);
});

test("with the app open on screen an iPhone shows no banner, as the website and Android show none", () => {
  assert.deepEqual(JSON.parse(read("capacitor.config.json")).plugins.FirebaseMessaging, { presentationOptions: [] });
});
