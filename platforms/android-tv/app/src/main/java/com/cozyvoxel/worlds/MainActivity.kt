package com.cozyvoxel.worlds

import android.annotation.SuppressLint
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var billingBridge: BillingBridge
    private var localRemoteServer: LocalRemoteServer? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        webView = WebView(this).apply {
            setBackgroundColor(0xFF0E0B1A.toInt())
            isFocusable = true
            isFocusableInTouchMode = true
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                allowContentAccess = true
                databaseEnabled = true
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = true
                loadWithOverviewMode = true
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            }
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    injectLanRemoteInfo()
                }
            }
        }

        billingBridge = BillingBridge(this) { eventJson ->
            mainHandler.post {
                dispatchJsCallback("window.__onAndroidBillingEvent", eventJson)
            }
        }
        webView.addJavascriptInterface(billingBridge, "AndroidBilling")
        webView.addJavascriptInterface(AndroidNativeBridge(), "AndroidNative")

        setContentView(webView)
        startLocalRemoteServer()
        webView.loadUrl("file:///android_asset/public/index.html")
        webView.requestFocus()
    }

    private fun startLocalRemoteServer() {
        val server = LocalRemoteServer(
            context = this,
            port = REMOTE_SERVER_PORT,
            onRemoteStateUpdate = { stateJson ->
                mainHandler.post {
                    dispatchJsCallback("window.__onRemoteStateUpdate", stateJson)
                }
            }
        )
        localRemoteServer = server
        server.start()
    }

    private fun injectLanRemoteInfo() {
        val server = localRemoteServer ?: return
        val info = JSONObject().apply {
            put("ip", server.getLocalIpAddress())
            put("port", REMOTE_SERVER_PORT)
            put("url", server.getRemoteUrl())
            put("apiBase", server.getBaseUrl())
            put("platform", "android-tv")
        }
        dispatchJsCallback("window.__setLanRemoteInfo", info.toString())
    }

    inner class AndroidNativeBridge {
        @JavascriptInterface
        fun syncTvState(stateJson: String) {
            localRemoteServer?.updateStateFromTv(stateJson)
        }
    }

    private fun dispatchJsCallback(fnName: String, jsonPayload: String) {
        if (!::webView.isInitialized) return
        val script = "if (typeof $fnName === 'function') { $fnName($jsonPayload); }"
        webView.evaluateJavascript(script, null)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            val jsKey = when (event.keyCode) {
                KeyEvent.KEYCODE_DPAD_UP -> "ArrowUp"
                KeyEvent.KEYCODE_DPAD_DOWN -> "ArrowDown"
                KeyEvent.KEYCODE_DPAD_LEFT -> "ArrowLeft"
                KeyEvent.KEYCODE_DPAD_RIGHT -> "ArrowRight"
                KeyEvent.KEYCODE_DPAD_CENTER,
                KeyEvent.KEYCODE_ENTER,
                KeyEvent.KEYCODE_NUMPAD_ENTER -> "Enter"
                KeyEvent.KEYCODE_BACK -> "Escape"
                KeyEvent.KEYCODE_MENU -> "ContextMenu"
                KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "MediaPlayPause"
                else -> null
            }

            if (jsKey != null) {
                val safeKey = JSONObject.quote(jsKey)
                val code = event.keyCode
                webView.evaluateJavascript(
                    "(function(){var e=new KeyboardEvent('keydown',{key:$safeKey,keyCode:$code,which:$code,bubbles:true,cancelable:true});document.dispatchEvent(e);})();",
                    null
                )
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            hideSystemUi()
        }
    }

    @Suppress("DEPRECATION")
    private fun hideSystemUi() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            )
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            webView.onResume()
            webView.resumeTimers()
        }
    }

    override fun onPause() {
        if (::webView.isInitialized) {
            webView.onPause()
            webView.pauseTimers()
        }
        super.onPause()
    }

    override fun onDestroy() {
        localRemoteServer?.stop()
        localRemoteServer = null
        if (::billingBridge.isInitialized) {
            billingBridge.release()
        }
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("AndroidBilling")
            webView.removeJavascriptInterface("AndroidNative")
            webView.loadUrl("about:blank")
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }

    companion object {
        const val REMOTE_SERVER_PORT = 3838
    }
}
