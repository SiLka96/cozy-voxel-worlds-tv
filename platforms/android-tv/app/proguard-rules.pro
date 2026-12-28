# Preserve JavaScript interface bridge methods for WebView
-keepattributes JavascriptInterface
-keepclassmembers class com.cozyvoxel.worlds.BillingBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve Google Play Billing Library classes
-keep class com.android.billingclient.api.** { *; }

# Keep source file and line numbers for readable stack traces
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
