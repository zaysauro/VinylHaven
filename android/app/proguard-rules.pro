# Métodos chamados pelo JavaScript do site
-keepclassmembers class com.vinylhaven.app.WebBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
