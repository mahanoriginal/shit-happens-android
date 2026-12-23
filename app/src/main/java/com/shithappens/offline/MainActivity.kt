package com.shithappens.offline

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import com.shithappens.offline.audio.NativeSoundEngine
import com.shithappens.offline.network.RoomHub
import org.json.JSONObject

class MainActivity : AppCompatActivity(), RoomHub.Callback {

    private lateinit var webView: WebView
    private lateinit var roomHub: RoomHub
    private lateinit var soundEngine: NativeSoundEngine
    private lateinit var nativeBridge: NativeBridge
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris = if (result.resultCode == RESULT_OK) {
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        } else null
        fileChooserCallback?.onReceiveValue(uris)
        fileChooserCallback = null
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        // Notify JS UI to refresh Bluetooth / device status
        dispatchToJs("PERMISSIONS_UPDATED", JSONObject().apply {
            put("btEnabled", roomHub.bluetooth.isEnabled())
            put("ip", roomHub.hotspot.getLocalIpAddress())
        })
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        roomHub = RoomHub(applicationContext, this)
        soundEngine = NativeSoundEngine(applicationContext)
        nativeBridge = NativeBridge(this, roomHub, soundEngine)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#09090D"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_NO_CACHE
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            overScrollMode = WebView.OVER_SCROLL_NEVER

            addJavascriptInterface(nativeBridge, "AndroidBridge")

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    view: WebView?,
                    callback: ValueCallback<Array<Uri>>?,
                    params: FileChooserParams?
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = callback
                    return try {
                        fileChooserLauncher.launch(params?.createIntent())
                        true
                    } catch (_: Exception) {
                        fileChooserCallback = null
                        false
                    }
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val host = request.url.host ?: ""
                    return host != WebViewAssetLoader.DEFAULT_DOMAIN
                }
            }
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")

        requestOfflinePermissions()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("window.app && window.app.handleHardwareBack ? window.app.handleHardwareBack() : false") { res ->
                    if (res != "true") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        })
    }

    fun requestOfflinePermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            needed += Manifest.permission.BLUETOOTH_CONNECT
            needed += Manifest.permission.BLUETOOTH_SCAN
            needed += Manifest.permission.BLUETOOTH_ADVERTISE
        } else {
            needed += Manifest.permission.ACCESS_FINE_LOCATION
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            needed += Manifest.permission.NEARBY_WIFI_DEVICES
        }
        val missing = needed.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        }
    }

    @SuppressLint("MissingPermission")
    fun requestBluetoothDiscoverable() {
        try {
            val intent = Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE).apply {
                putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 300)
            }
            startActivity(intent)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
            } catch (_: Exception) {}
        }
    }

    fun openTetherSettings() {
        try {
            val intent = Intent(Intent.ACTION_MAIN).apply {
                setClassName("com.android.settings", "com.android.settings.TetherSettings")
            }
            startActivity(intent)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS))
            } catch (_: Exception) {
                startActivity(Intent(Settings.ACTION_SETTINGS))
            }
        }
    }

    override fun onEvent(eventType: String, payload: JSONObject) {
        dispatchToJs(eventType, payload)
    }

    private fun dispatchToJs(eventType: String, payload: JSONObject) {
        val envelope = JSONObject().apply {
            put("event", eventType)
            put("payload", payload)
        }.toString()
        val quoted = JSONObject.quote(envelope)
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("window.__onNativeEvent && window.__onNativeEvent($quoted);", null)
            }
        }
    }

    override fun onPause() {
        if (::soundEngine.isInitialized) soundEngine.onPause()
        if (::webView.isInitialized) {
            webView.evaluateJavascript("window.__onAppLifecycle && window.__onAppLifecycle('pause');", null)
            webView.onPause()
        }
        super.onPause()
    }

    override fun onStop() {
        if (::soundEngine.isInitialized) soundEngine.onPause()
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        if (::soundEngine.isInitialized) soundEngine.onResume()
        if (::webView.isInitialized) {
            webView.onResume()
            webView.evaluateJavascript("window.__onAppLifecycle && window.__onAppLifecycle('resume');", null)
        }
    }

    override fun onDestroy() {
        if (::soundEngine.isInitialized) soundEngine.release()
        roomHub.stopAll()
        if (::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }
}
