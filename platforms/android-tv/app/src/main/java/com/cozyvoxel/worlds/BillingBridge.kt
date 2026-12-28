package com.cozyvoxel.worlds

import android.app.Activity
import android.webkit.JavascriptInterface
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

class BillingBridge(
    private val activity: Activity,
    private val onEvent: (String) -> Unit
) : PurchasesUpdatedListener {

    private val productCache = ConcurrentHashMap<String, ProductDetails>()

    private val billingClient: BillingClient = BillingClient.newBuilder(activity)
        .setListener(this)
        .enablePendingPurchases(
            PendingPurchasesParams.newBuilder()
                .enableOneTimeProducts()
                .build()
        )
        .build()

    @Volatile
    private var isConnected = false

    init {
        connect()
    }

    private fun connect(onReady: (() -> Unit)? = null) {
        if (isConnected && billingClient.isReady) {
            onReady?.invoke()
            return
        }
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    isConnected = true
                    queryCatalog()
                    queryExistingEntitlements()
                    onReady?.invoke()
                } else {
                    isConnected = false
                    emitEvent("error", JSONObject().apply {
                        put("code", result.responseCode)
                        put("message", result.debugMessage)
                    })
                }
            }

            override fun onBillingServiceDisconnected() {
                isConnected = false
            }
        })
    }

    private fun queryCatalog() {
        val subsProducts = listOf(SKU_MONTHLY, SKU_YEARLY).map { sku ->
            QueryProductDetailsParams.Product.newBuilder()
                .setProductId(sku)
                .setProductType(BillingClient.ProductType.SUBS)
                .build()
        }
        val inappProducts = listOf(
            QueryProductDetailsParams.Product.newBuilder()
                .setProductId(SKU_LIFETIME)
                .setProductType(BillingClient.ProductType.INAPP)
                .build()
        )

        billingClient.queryProductDetailsAsync(
            QueryProductDetailsParams.newBuilder().setProductList(subsProducts).build()
        ) { result, details ->
            if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                details.forEach { productCache[it.productId] = it }
                emitCatalog()
            }
        }

        billingClient.queryProductDetailsAsync(
            QueryProductDetailsParams.newBuilder().setProductList(inappProducts).build()
        ) { result, details ->
            if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                details.forEach { productCache[it.productId] = it }
                emitCatalog()
            }
        }
    }

    private fun emitCatalog() {
        val list = JSONArray()
        productCache.values.forEach { pd ->
            val obj = JSONObject().apply {
                put("skuId", pd.productId)
                put("type", pd.productType)
                put("title", pd.title)
                put("description", pd.description)
                val price = when (pd.productType) {
                    BillingClient.ProductType.INAPP -> pd.oneTimePurchaseOfferDetails?.formattedPrice
                    else -> pd.subscriptionOfferDetails
                        ?.firstOrNull()
                        ?.pricingPhases
                        ?.pricingPhaseList
                        ?.firstOrNull()
                        ?.formattedPrice
                }
                put("formattedPrice", price ?: "")
            }
            list.put(obj)
        }
        emitEvent("catalog", JSONObject().put("products", list))
    }

    @JavascriptInterface
    fun isReady(): Boolean = isConnected && billingClient.isReady

    @JavascriptInterface
    fun getCatalogJson(): String {
        val list = JSONArray()
        productCache.values.forEach { pd ->
            list.put(
                JSONObject().apply {
                    put("skuId", pd.productId)
                    put("type", pd.productType)
                    put("title", pd.title)
                }
            )
        }
        return list.toString()
    }

    @JavascriptInterface
    fun purchase(skuId: String): String {
        val cleanSku = skuId.trim()
        if (cleanSku !in ALL_SKUS) {
            emitEvent("error", JSONObject().put("message", "UNKNOWN_SKU").put("skuId", cleanSku))
            return JSONObject().put("ok", false).put("error", "UNKNOWN_SKU").toString()
        }

        connect {
            val details = productCache[cleanSku]
            if (details == null) {
                queryAndLaunchPurchase(cleanSku)
            } else {
                launchBillingFlow(details)
            }
        }

        return JSONObject().put("ok", true).put("pending", true).put("skuId", cleanSku).toString()
    }

    private fun queryAndLaunchPurchase(skuId: String) {
        val type = if (skuId == SKU_LIFETIME) {
            BillingClient.ProductType.INAPP
        } else {
            BillingClient.ProductType.SUBS
        }
        val params = QueryProductDetailsParams.newBuilder()
            .setProductList(
                listOf(
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(skuId)
                        .setProductType(type)
                        .build()
                )
            )
            .build()

        billingClient.queryProductDetailsAsync(params) { result, details ->
            val match = details.firstOrNull { it.productId == skuId }
            if (result.responseCode == BillingClient.BillingResponseCode.OK && match != null) {
                productCache[match.productId] = match
                launchBillingFlow(match)
            } else {
                emitEvent("error", JSONObject().apply {
                    put("message", "PRODUCT_NOT_FOUND")
                    put("skuId", skuId)
                    put("code", result.responseCode)
                })
            }
        }
    }

    private fun launchBillingFlow(details: ProductDetails) {
        val productParamsBuilder = BillingFlowParams.ProductDetailsParams.newBuilder()
            .setProductDetails(details)

        if (details.productType == BillingClient.ProductType.SUBS) {
            val offerToken = details.subscriptionOfferDetails?.firstOrNull()?.offerToken
            if (offerToken.isNullOrBlank()) {
                emitEvent("error", JSONObject().put("message", "NO_SUBSCRIPTION_OFFER").put("skuId", details.productId))
                return
            }
            productParamsBuilder.setOfferToken(offerToken)
        }

        val flowParams = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(listOf(productParamsBuilder.build()))
            .build()

        activity.runOnUiThread {
            val billingResult = billingClient.launchBillingFlow(activity, flowParams)
            if (billingResult.responseCode != BillingClient.BillingResponseCode.OK) {
                emitEvent("error", JSONObject().apply {
                    put("code", billingResult.responseCode)
                    put("message", billingResult.debugMessage)
                    put("skuId", details.productId)
                })
            }
        }
    }

    @JavascriptInterface
    fun restore(): String {
        connect {
            queryExistingEntitlements(notifyIfEmpty = true)
        }
        return JSONObject().put("ok", true).put("pending", true).toString()
    }

    private fun queryExistingEntitlements(notifyIfEmpty: Boolean = false) {
        var foundAny = false
        val subsParams = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.SUBS)
            .build()
        val inappParams = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build()

        billingClient.queryPurchasesAsync(subsParams) { result, purchases ->
            if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                val valid = purchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }
                if (valid.isNotEmpty()) {
                    foundAny = true
                    valid.forEach { handlePurchase(it, isRestore = true) }
                }
            }
            billingClient.queryPurchasesAsync(inappParams) { inappResult, inappPurchases ->
                if (inappResult.responseCode == BillingClient.BillingResponseCode.OK) {
                    val valid = inappPurchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }
                    if (valid.isNotEmpty()) {
                        foundAny = true
                        valid.forEach { handlePurchase(it, isRestore = true) }
                    }
                }
                if (notifyIfEmpty && !foundAny) {
                    emitEvent("restored", JSONObject().put("isPro", false).put("restored", false))
                }
            }
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                purchases.orEmpty().forEach { purchase ->
                    when (purchase.purchaseState) {
                        Purchase.PurchaseState.PURCHASED -> handlePurchase(purchase, isRestore = false)
                        Purchase.PurchaseState.PENDING -> {
                            emitEvent("pending", JSONObject().put("products", JSONArray(purchase.products)))
                        }
                        else -> Unit
                    }
                }
            }

            BillingClient.BillingResponseCode.USER_CANCELED -> {
                emitEvent("canceled", JSONObject().put("code", result.responseCode))
            }

            else -> {
                emitEvent("error", JSONObject().apply {
                    put("code", result.responseCode)
                    put("message", result.debugMessage)
                })
            }
        }
    }

    private fun handlePurchase(purchase: Purchase, isRestore: Boolean) {
        val skuId = purchase.products.firstOrNull() ?: return
        if (!purchase.isAcknowledged) {
            val ackParams = AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.purchaseToken)
                .build()
            billingClient.acknowledgePurchase(ackParams) { ackResult ->
                if (ackResult.responseCode == BillingClient.BillingResponseCode.OK) {
                    emitUnlocked(skuId, isRestore)
                } else {
                    emitEvent("error", JSONObject().apply {
                        put("code", ackResult.responseCode)
                        put("message", ackResult.debugMessage)
                    })
                }
            }
        } else {
            emitUnlocked(skuId, isRestore)
        }
    }

    private fun emitUnlocked(skuId: String, isRestore: Boolean) {
        val payload = JSONObject().apply {
            put("isPro", true)
            put("planId", skuId)
            put("skuId", skuId)
            put("restored", isRestore)
        }
        emitEvent(if (isRestore) "restored" else "purchased", payload)
    }

    private fun emitEvent(type: String, payload: JSONObject) {
        val wrapper = JSONObject().apply {
            put("type", type)
            put("payload", payload)
        }
        onEvent(wrapper.toString())
    }

    fun release() {
        isConnected = false
        billingClient.endConnection()
    }

    companion object {
        const val SKU_MONTHLY = "cozy_pro_monthly"
        const val SKU_YEARLY = "cozy_pro_yearly"
        const val SKU_LIFETIME = "cozy_pro_lifetime"
        val ALL_SKUS = setOf(SKU_MONTHLY, SKU_YEARLY, SKU_LIFETIME)
    }
}
