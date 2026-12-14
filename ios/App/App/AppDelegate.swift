import UIKit
import Capacitor
import FirebaseCore
import FirebaseAppCheck

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // App Check (Easy Mode): Firebase takes the provider only if it is
        // set before FirebaseApp.configure(). The App Check plugin configures
        // Firebase when it loads and sets App Attest later, in initialize(),
        // which is too late: the app then fell back to DeviceCheck, which the
        // Firebase project does not have, got no pass, and every Easy Mode
        // call was refused (401). Found on the 1.2 build 1 TestFlight copy,
        // Dec 9, 2026. Doing both here first, before Capacitor loads the
        // plugins, makes App Attest the provider; the plugin then finds
        // Firebase already configured.
        if FirebaseApp.app() == nil && FirebaseOptions.defaultOptions() != nil {
            AppCheck.setAppCheckProviderFactory(AppAttestFactory())
            FirebaseApp.configure()
        }
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    // "Everyone has voted" (index.html, "everyone-has-voted notifications").
    // Apple hands the app its notification address here, and the
    // FirebaseMessaging plugin turns it into the Cloud Messaging address the
    // server sends to. The plugin listens for these two posts; without them
    // Turn On never gets an address on an iPhone.
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

// App Attest on every iPhone the app supports (iOS 15 and later), the
// provider registered for the iPhone app in Firebase App Check. The
// simulator has no App Attest, so it keeps Firebase's own choice there, the
// debug provider (mise run ios-test runs against the emulators, which take
// any pass).
final class AppAttestFactory: NSObject, AppCheckProviderFactory {
    func createProvider(with app: FirebaseApp) -> AppCheckProvider? {
        #if targetEnvironment(simulator)
        return AppCheckDebugProvider(app: app)
        #else
        return AppAttestProvider(app: app)
        #endif
    }
}
