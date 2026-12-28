package com.cozyvoxel.worlds

import android.annotation.SuppressLint
import android.service.dreams.DreamService
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

class CozyVoxelDreamService : DreamService() {

    private var webView: WebView? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isInteractive = false
        isFullscreen = true
        isScreenBright = true

        val view = WebView(this).apply {
            setBackgroundColor(0xFF0E0B1A.toInt())
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = true
                loadWithOverviewMode = true
            }
            webChromeClient = WebChromeClient()
            webViewClient = WebViewClient()
            loadUrl("file:///android_asset/public/index.html#screensaver")
        }

        webView = view
        setContentView(view)
    }

    override fun onDreamingStarted() {
        super.onDreamingStarted()
        webView?.onResume()
        webView?.resumeTimers()
    }

    override fun onDreamingStopped() {
        webView?.onPause()
        webView?.pauseTimers()
        super.onDreamingStopped()
    }

    override fun onDetachedFromWindow() {
        webView?.apply {
            stopLoading()
            loadUrl("about:blank")
            clearHistory()
            destroy()
        }
        webView = null
        super.onDetachedFromWindow()
    }
}
