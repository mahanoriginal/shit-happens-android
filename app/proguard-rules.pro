# Keep JavascriptInterface methods for WebView bridge
-keepclassmembers class com.shithappens.offline.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
