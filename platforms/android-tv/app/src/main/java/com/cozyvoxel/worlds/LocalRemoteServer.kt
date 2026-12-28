package com.cozyvoxel.worlds

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.OutputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.abs

class LocalRemoteServer(
    private val context: Context,
    private val port: Int = 3838,
    private val onRemoteStateUpdate: (String) -> Unit
) {
    private data class ChallengeEntry(val answer: Int, val expiresAt: Long)
    private data class SseClient(val output: OutputStream, val lock: Any = Any())

    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private val acceptExecutor: ExecutorService = Executors.newSingleThreadExecutor()
    private val executor: ExecutorService = ThreadPoolExecutor(
        2,
        16,
        30L,
        TimeUnit.SECONDS,
        LinkedBlockingQueue(32),
        ThreadPoolExecutor.AbortPolicy()
    )
    private val sseClients = CopyOnWriteArrayList<SseClient>()
    private val currentState = AtomicReference(defaultStateJson())
    private val challenges = ConcurrentHashMap<String, ChallengeEntry>()
    private val random = SecureRandom()

    private val freeWorldIds = setOf(
        "campfire-village",
        "floating-waterfall",
        "sakura-garden"
    )

    private val validSkuIds = setOf(
        "cozy_pro_monthly",
        "cozy_pro_yearly",
        "cozy_pro_lifetime"
    )

    private val worldDefaultSounds: Map<String, Map<String, Int>> = mapOf(
        "campfire-village" to mapOf("fire" to 75, "wind" to 20),
        "floating-waterfall" to mapOf("stream" to 70, "wind" to 30),
        "sakura-garden" to mapOf("stream" to 55, "wind" to 25),
        "night-rain-train" to mapOf("rain" to 75, "whitenoise" to 20),
        "coral-reef" to mapOf("waves" to 65, "stream" to 30),
        "mountain-cabin" to mapOf("fire" to 65, "wind" to 45),
        "cyber-lofi-room" to mapOf("rain" to 70, "whitenoise" to 15),
        "space-station" to mapOf("whitenoise" to 55, "wind" to 15),
        "lighthouse-cove" to mapOf("waves" to 75, "wind" to 35),
        "desert-oasis" to mapOf("fire" to 50, "wind" to 35),
        "autumn-windmill" to mapOf("wind" to 45, "stream" to 50),
        "crystal-cavern" to mapOf("stream" to 65, "whitenoise" to 15),
        "cloud-observatory" to mapOf("wind" to 55, "whitenoise" to 20),
        "greenhouse-rain" to mapOf("rain" to 80, "fire" to 25)
    )

    fun start() {
        if (!running.compareAndSet(false, true)) return
        acceptExecutor.execute {
            try {
                val socket = ServerSocket()
                socket.reuseAddress = true
                socket.bind(InetSocketAddress(port))
                serverSocket = socket
                while (running.get()) {
                    val client = try {
                        socket.accept()
                    } catch (_: Exception) {
                        if (!running.get()) break else continue
                    }
                    try {
                        executor.execute { handleClient(client) }
                    } catch (_: Exception) {
                        try {
                            client.close()
                        } catch (_: Exception) {
                        }
                    }
                }
            } catch (_: Exception) {
                running.set(false)
            }
        }
    }

    fun stop() {
        if (!running.compareAndSet(true, false)) return
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        serverSocket = null
        sseClients.forEach { client ->
            try {
                client.output.close()
            } catch (_: Exception) {
            }
        }
        sseClients.clear()
        challenges.clear()
        acceptExecutor.shutdownNow()
        executor.shutdownNow()
    }

    fun updateStateFromTv(stateJson: String) {
        val merged = mergeRawStateFromTv(currentState.get(), stateJson)
        currentState.set(merged)
        broadcastSseEvent("state", merged)
    }

    fun getLocalIpAddress(): String {
        return try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            while (interfaces.hasMoreElements()) {
                val nif = interfaces.nextElement()
                if (!nif.isUp || nif.isLoopback) continue
                val addrs = nif.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val host = addr.hostAddress ?: continue
                        if (!host.startsWith("169.254.")) return host
                    }
                }
            }
            "127.0.0.1"
        } catch (_: Exception) {
            "127.0.0.1"
        }
    }

    fun getBaseUrl(): String = "http://${getLocalIpAddress()}:$port"
    fun getRemoteUrl(): String = "${getBaseUrl()}/remote"

    private fun handleClient(socket: Socket) {
        var isSse = false
        try {
            socket.soTimeout = 15000
            val input = BufferedInputStream(socket.getInputStream())
            val output = socket.getOutputStream()

            val headerBytes = readHeaders(input) ?: return
            val headerText = String(headerBytes, StandardCharsets.UTF_8)
            val lines = headerText.split("\r\n")
            if (lines.isEmpty()) return

            val requestParts = lines[0].split(" ")
            if (requestParts.size < 2) return
            val method = requestParts[0].uppercase()
            val rawPath = requestParts[1].substringBefore("?")

            val contentLength = lines
                .firstOrNull { it.lowercase().startsWith("content-length:") }
                ?.substringAfter(":")
                ?.trim()
                ?.toIntOrNull()
                ?: 0

            if (contentLength > 65536) {
                sendJson(output, 413, """{"ok":false,"error":"PAYLOAD_TOO_LARGE"}""")
                return
            }

            val body = if (contentLength in 1..65536) {
                val buf = ByteArray(contentLength)
                var read = 0
                while (read < contentLength) {
                    val n = input.read(buf, read, contentLength - read)
                    if (n <= 0) break
                    read += n
                }
                String(buf, 0, read, StandardCharsets.UTF_8)
            } else {
                ""
            }

            if (method == "OPTIONS") {
                sendResponse(output, 204, "text/plain", ByteArray(0))
                return
            }

            when {
                method == "GET" && rawPath == "/api/info" -> {
                    val ip = getLocalIpAddress()
                    val info = JSONObject().apply {
                        put("ok", true)
                        put("app", "Cozy Voxel Worlds TV")
                        put("appId", "com.cozyvoxel.worlds")
                        put("version", "1.0.0")
                        put("platform", "android-tv")
                        put("ip", ip)
                        put("lanIp", ip)
                        put("port", port)
                        put("remoteUrl", getRemoteUrl())
                        put("lanClients", sseClients.size)
                    }
                    sendJson(output, 200, info.toString())
                }

                method == "GET" && rawPath == "/api/state" -> {
                    val stateJson = pruneExpiredDemo(System.currentTimeMillis())
                    sendJson(output, 200, wrapStateOk(stateJson))
                }

                (method == "POST" || method == "PUT") && rawPath == "/api/state" -> {
                    handlePostState(output, body)
                }

                method == "POST" && rawPath == "/api/billing/challenge" -> {
                    handleBillingChallenge(output)
                }

                method == "POST" && rawPath == "/api/billing/unlock" -> {
                    handleBillingUnlock(output, body)
                }

                method == "POST" && rawPath == "/api/billing/reset" -> {
                    handleBillingReset(output)
                }

                method == "POST" && rawPath == "/api/billing/restore" -> {
                    val stateJson = pruneExpiredDemo(System.currentTimeMillis())
                    val stateObj = JSONObject(stateJson)
                    val res = JSONObject().apply {
                        put("ok", true)
                        put("restored", stateObj.optBoolean("isPro", false))
                        put("state", stateObj)
                    }
                    sendJson(output, 200, res.toString())
                }

                method == "GET" && rawPath == "/api/events" -> {
                    isSse = true
                    socket.soTimeout = 0
                    val headers = buildString {
                        append("HTTP/1.1 200 OK\r\n")
                        append("Content-Type: text/event-stream; charset=utf-8\r\n")
                        append("Cache-Control: no-cache\r\n")
                        append("Connection: keep-alive\r\n")
                        append("Access-Control-Allow-Origin: *\r\n\r\n")
                    }
                    output.write(headers.toByteArray(StandardCharsets.UTF_8))
                    val stateJson = pruneExpiredDemo(System.currentTimeMillis())
                    val initMsg = "event: state\ndata: $stateJson\n\n".toByteArray(StandardCharsets.UTF_8)
                    val sseClient = SseClient(output)
                    synchronized(sseClient.lock) {
                        output.write(initMsg)
                        output.flush()
                    }
                    sseClients.add(sseClient)
                    while (running.get() && !socket.isClosed) {
                        Thread.sleep(15000)
                        try {
                            synchronized(sseClient.lock) {
                                output.write(": heartbeat\n\n".toByteArray(StandardCharsets.UTF_8))
                                output.flush()
                            }
                        } catch (_: Exception) {
                            break
                        }
                    }
                    sseClients.remove(sseClient)
                }

                method == "GET" -> {
                    serveAsset(output, rawPath)
                }

                else -> {
                    sendJson(output, 404, """{"ok":false,"error":"NOT_FOUND"}""")
                }
            }
        } catch (_: Exception) {
        } finally {
            if (!isSse) {
                try {
                    socket.close()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun handlePostState(output: OutputStream, body: String) {
        val now = System.currentTimeMillis()
        val baseJson = pruneExpiredDemo(now)
        val base = JSONObject(baseJson)
        val patch = try {
            if (body.isBlank()) JSONObject() else JSONObject(body)
        } catch (_: Exception) {
            sendJson(output, 400, """{"ok":false,"error":"INVALID_JSON"}""")
            return
        }

        if (patch.has("isPro") || patch.has("planId")) {
            val err = JSONObject().apply {
                put("ok", false)
                put("error", "BILLING_ENDPOINT_REQUIRED")
                put("state", base)
            }
            sendJson(output, 403, err.toString())
            return
        }

        val isPro = base.optBoolean("isPro", false)

        if (patch.has("worldId")) {
            val targetWorld = patch.optString("worldId", "")
            if (targetWorld.isNotEmpty() && !isPro && !freeWorldIds.contains(targetWorld)) {
                val err = JSONObject().apply {
                    put("ok", false)
                    put("error", "PRO_REQUIRED")
                    put("gatedFeature", "world")
                    put("targetWorldId", targetWorld)
                    put("state", base)
                }
                sendJson(output, 403, err.toString())
                return
            }
        }

        if (patch.has("timeOfDay") && patch.optString("timeOfDay") == "auto" && !isPro) {
            val err = JSONObject().apply {
                put("ok", false)
                put("error", "PRO_REQUIRED")
                put("gatedFeature", "timeOfDay")
                put("state", base)
            }
            sendJson(output, 403, err.toString())
            return
        }

        if (patch.has("sequencerMinutes") && patch.optInt("sequencerMinutes", 0) > 0 && !isPro) {
            val err = JSONObject().apply {
                put("ok", false)
                put("error", "PRO_REQUIRED")
                put("gatedFeature", "sequencer")
                put("state", base)
            }
            sendJson(output, 403, err.toString())
            return
        }

        if (patch.has("sounds") && !patch.isNull("sounds") && !isPro) {
            val err = JSONObject().apply {
                put("ok", false)
                put("error", "PRO_REQUIRED")
                put("gatedFeature", "mixer")
                put("state", base)
            }
            sendJson(output, 403, err.toString())
            return
        }

        // Apply valid patch fields
        val keys = patch.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            if (key == "__proto__" || key == "constructor" || key == "prototype") continue
            when (key) {
                "startDemoWorldId" -> {
                    val demoWorld = patch.optString("startDemoWorldId", "")
                    if (demoWorld.isNotEmpty() && worldDefaultSounds.containsKey(demoWorld)) {
                        base.put("demoWorldId", demoWorld)
                        base.put("demoEndsAt", now + DEMO_DURATION_MS)
                        base.put("sounds", buildDefaultSoundsJson(demoWorld))
                    }
                }
                "stopDemo" -> {
                    if (patch.optBoolean("stopDemo", false)) {
                        base.put("demoWorldId", JSONObject.NULL)
                        base.put("demoEndsAt", JSONObject.NULL)
                        val activeWorld = base.optString("worldId", "campfire-village")
                        base.put("sounds", buildDefaultSoundsJson(activeWorld))
                    }
                }
                "sleepTimerMinutes" -> {
                    val mins = patch.optInt("sleepTimerMinutes", 0).coerceAtLeast(0)
                    base.put("sleepTimerMinutes", mins)
                    if (mins > 0) {
                        base.put("sleepEndsAt", now + mins * 60_000L)
                    } else {
                        base.put("sleepEndsAt", JSONObject.NULL)
                    }
                }
                "worldId" -> {
                    val wid = patch.optString("worldId", base.optString("worldId", "campfire-village"))
                    base.put("worldId", wid)
                    base.put("demoWorldId", JSONObject.NULL)
                    base.put("demoEndsAt", JSONObject.NULL)
                    if (!isPro) {
                        base.put("sounds", buildDefaultSoundsJson(wid))
                    }
                }
                "sounds" -> {
                    val value = patch.optJSONObject("sounds")
                    if (value != null) {
                        val sounds = base.optJSONObject("sounds") ?: JSONObject()
                        val skeys = value.keys()
                        while (skeys.hasNext()) {
                            val sk = skeys.next()
                            if (sk == "__proto__" || sk == "constructor" || sk == "prototype") continue
                            sounds.put(sk, value.optInt(sk, 0).coerceIn(0, 100))
                        }
                        base.put("sounds", sounds)
                    }
                }
                "masterVolume" -> base.put("masterVolume", patch.optInt("masterVolume", 70).coerceIn(0, 100))
                "brightness" -> base.put("brightness", patch.optInt("brightness", 92).coerceIn(20, 100))
                "isPro", "planId", "demoWorldId", "demoEndsAt", "sleepEndsAt", "updatedAt" -> {
                    // Managed exclusively above or by billing endpoints
                }
                else -> base.put(key, patch.get(key))
            }
        }

        base.put("updatedAt", now)
        val nextJson = base.toString()
        currentState.set(nextJson)
        onRemoteStateUpdate(nextJson)
        broadcastSseEvent("state", nextJson)
        sendJson(output, 200, wrapStateOk(nextJson))
    }

    private fun handleBillingChallenge(output: OutputStream) {
        val now = System.currentTimeMillis()
        pruneExpiredChallenges(now)

        val a = 12 + random.nextInt(14)
        val b = 3 + random.nextInt(7)
        val c = 2 + random.nextInt(8)
        val answer = a + b * c
        val question = "$a + $b × $c = ?"

        val optionSet = linkedSetOf(answer)
        while (optionSet.size < 4) {
            val offset = (random.nextInt(11) - 5) * (if (random.nextBoolean()) 1 else 2)
            val candidate = answer + offset
            if (candidate > 0 && candidate != answer) {
                optionSet.add(candidate)
            }
        }
        val optionsList = optionSet.toMutableList()
        for (i in optionsList.lastIndex downTo 1) {
            val j = random.nextInt(i + 1)
            val tmp = optionsList[i]
            optionsList[i] = optionsList[j]
            optionsList[j] = tmp
        }

        val challengeId = "pg_" + UUID.randomUUID().toString().replace("-", "").take(16)
        challenges[challengeId] = ChallengeEntry(answer = answer, expiresAt = now + CHALLENGE_TTL_MS)

        val optsArr = JSONArray()
        optionsList.forEach { optsArr.put(it) }

        val res = JSONObject().apply {
            put("ok", true)
            put("challengeId", challengeId)
            put("question", question)
            put("options", optsArr)
        }
        sendJson(output, 200, res.toString())
    }

    private fun handleBillingUnlock(output: OutputStream, body: String) {
        val req = try {
            if (body.isBlank()) JSONObject() else JSONObject(body)
        } catch (_: Exception) {
            sendJson(output, 400, """{"ok":false,"error":"INVALID_JSON"}""")
            return
        }

        val skuId = req.optString("skuId", "")
        if (!validSkuIds.contains(skuId)) {
            sendJson(output, 400, """{"ok":false,"error":"INVALID_SKU"}""")
            return
        }

        val now = System.currentTimeMillis()
        pruneExpiredChallenges(now)
        val challengeId = req.optString("challengeId", "")
        val stored = if (challengeId.isNotEmpty()) challenges.remove(challengeId) else null
        val hasAnswer = req.has("answer") && !req.isNull("answer")
        val parsedAnswer = if (hasAnswer) req.optDouble("answer", Double.NaN) else Double.NaN

        if (
            stored == null ||
            now >= stored.expiresAt ||
            parsedAnswer.isNaN() ||
            abs(parsedAnswer - stored.answer.toDouble()) > 0.001
        ) {
            sendJson(output, 403, """{"ok":false,"error":"PARENTAL_GATE_FAILED"}""")
            return
        }

        val now = System.currentTimeMillis()
        val base = JSONObject(currentState.get())
        base.put("isPro", true)
        base.put("planId", skuId)
        base.put("demoWorldId", JSONObject.NULL)
        base.put("demoEndsAt", JSONObject.NULL)
        base.put("updatedAt", now)

        val nextJson = base.toString()
        currentState.set(nextJson)
        onRemoteStateUpdate(nextJson)
        broadcastSseEvent("state", nextJson)
        sendJson(output, 200, wrapStateOk(nextJson))
    }

    private fun handleBillingReset(output: OutputStream) {
        val now = System.currentTimeMillis()
        val base = JSONObject(currentState.get())
        val curWorld = base.optString("worldId", "campfire-village")
        val nextWorld = if (freeWorldIds.contains(curWorld)) curWorld else "campfire-village"
        val curTod = base.optString("timeOfDay", "night")
        val nextTod = if (curTod == "auto") "night" else curTod

        base.put("isPro", false)
        base.put("planId", "free")
        base.put("worldId", nextWorld)
        base.put("timeOfDay", nextTod)
        base.put("sequencerMinutes", 0)
        base.put("demoWorldId", JSONObject.NULL)
        base.put("demoEndsAt", JSONObject.NULL)
        base.put("sounds", buildDefaultSoundsJson(nextWorld))
        base.put("updatedAt", now)

        val nextJson = base.toString()
        currentState.set(nextJson)
        onRemoteStateUpdate(nextJson)
        broadcastSseEvent("state", nextJson)
        sendJson(output, 200, wrapStateOk(nextJson))
    }

    private fun pruneExpiredDemo(now: Long): String {
        val json = currentState.get()
        return try {
            val obj = JSONObject(json)
            val demoWorld = obj.optString("demoWorldId", "")
            val demoEnds = obj.optLong("demoEndsAt", 0L)
            if (demoWorld.isNotEmpty() && demoEnds > 0L && now >= demoEnds) {
                val activeWorld = obj.optString("worldId", "campfire-village")
                obj.put("demoWorldId", JSONObject.NULL)
                obj.put("demoEndsAt", JSONObject.NULL)
                obj.put("sounds", buildDefaultSoundsJson(activeWorld))
                obj.put("updatedAt", now)
                val updated = obj.toString()
                currentState.set(updated)
                broadcastSseEvent("state", updated)
                updated
            } else {
                json
            }
        } catch (_: Exception) {
            json
        }
    }

    private fun pruneExpiredChallenges(now: Long) {
        val it = challenges.entries.iterator()
        while (it.hasNext()) {
            val entry = it.next()
            if (now >= entry.value.expiresAt) {
                it.remove()
            }
        }
    }

    private fun wrapStateOk(stateJson: String): String {
        return """{"ok":true,"state":$stateJson}"""
    }

    private fun serveAsset(output: OutputStream, rawPath: String) {
        val assetPath = when {
            rawPath == "/" || rawPath.isBlank() -> "public/index.html"
            rawPath == "/remote" || rawPath == "/remote/" -> "public/remote.html"
            else -> {
                val cleaned = rawPath.trimStart('/')
                if (cleaned.contains("..")) {
                    sendJson(output, 403, """{"ok":false,"error":"FORBIDDEN"}""")
                    return
                }
                "public/$cleaned"
            }
        }

        val bytes = try {
            context.assets.open(assetPath).use { it.readBytes() }
        } catch (_: Exception) {
            null
        }

        if (bytes == null) {
            sendJson(output, 404, """{"ok":false,"error":"ASSET_NOT_FOUND"}""")
            return
        }

        sendResponse(output, 200, mimeTypeFor(assetPath), bytes)
    }

    private fun broadcastSseEvent(event: String, jsonPayload: String) {
        val frame = "event: $event\ndata: $jsonPayload\n\n".toByteArray(StandardCharsets.UTF_8)
        sseClients.forEach { client ->
            try {
                synchronized(client.lock) {
                    client.output.write(frame)
                    client.output.flush()
                }
            } catch (_: Exception) {
                sseClients.remove(client)
                try {
                    client.output.close()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun sendJson(output: OutputStream, status: Int, json: String) {
        sendResponse(output, status, "application/json; charset=utf-8", json.toByteArray(StandardCharsets.UTF_8))
    }

    private fun sendResponse(output: OutputStream, status: Int, contentType: String, body: ByteArray) {
        val reason = when (status) {
            200 -> "OK"
            204 -> "No Content"
            400 -> "Bad Request"
            403 -> "Forbidden"
            404 -> "Not Found"
            413 -> "Payload Too Large"
            else -> "Error"
        }
        val headers = buildString {
            append("HTTP/1.1 $status $reason\r\n")
            append("Content-Type: $contentType\r\n")
            append("Content-Length: ${body.size}\r\n")
            append("Access-Control-Allow-Origin: *\r\n")
            append("Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS\r\n")
            append("Access-Control-Allow-Headers: Content-Type\r\n")
            append("Connection: close\r\n\r\n")
        }
        output.write(headers.toByteArray(StandardCharsets.UTF_8))
        if (body.isNotEmpty()) {
            output.write(body)
        }
        output.flush()
    }

    private fun readHeaders(input: BufferedInputStream): ByteArray? {
        val out = ByteArrayOutputStream()
        var matched = 0
        while (out.size() < 16384) {
            val b = input.read()
            if (b == -1) return null
            out.write(b)
            matched = when {
                matched == 0 && b == '\r'.code -> 1
                matched == 1 && b == '\n'.code -> 2
                matched == 2 && b == '\r'.code -> 3
                matched == 3 && b == '\n'.code -> 4
                b == '\r'.code -> 1
                else -> 0
            }
            if (matched == 4) return out.toByteArray()
        }
        return null
    }

    private fun mimeTypeFor(path: String): String {
        val lower = path.lowercase()
        return when {
            lower.endsWith(".html") -> "text/html; charset=utf-8"
            lower.endsWith(".css") -> "text/css; charset=utf-8"
            lower.endsWith(".js") -> "application/javascript; charset=utf-8"
            lower.endsWith(".json") -> "application/json; charset=utf-8"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".ico") -> "image/x-icon"
            else -> "application/octet-stream"
        }
    }

    private fun mergeRawStateFromTv(baseJson: String, patchJson: String): String {
        return try {
            val base = JSONObject(baseJson)
            val patch = JSONObject(patchJson)
            val keys = patch.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                if (key == "__proto__" || key == "constructor" || key == "prototype") continue
                val value = patch.get(key)
                if (key == "sounds" && value is JSONObject) {
                    val sounds = base.optJSONObject("sounds") ?: JSONObject()
                    val skeys = value.keys()
                    while (skeys.hasNext()) {
                        val sk = skeys.next()
                        if (sk == "__proto__" || sk == "constructor" || sk == "prototype") continue
                        sounds.put(sk, value.get(sk))
                    }
                    base.put("sounds", sounds)
                } else {
                    base.put(key, value)
                }
            }
            base.put("updatedAt", System.currentTimeMillis())
            base.toString()
        } catch (_: Exception) {
            baseJson
        }
    }

    private fun buildDefaultSoundsJson(worldId: String): JSONObject {
        val defaults = worldDefaultSounds[worldId] ?: mapOf("fire" to 75, "wind" to 20)
        return JSONObject().apply {
            put("fire", defaults["fire"] ?: 0)
            put("rain", defaults["rain"] ?: 0)
            put("wind", defaults["wind"] ?: 0)
            put("stream", defaults["stream"] ?: 0)
            put("waves", defaults["waves"] ?: 0)
            put("whitenoise", defaults["whitenoise"] ?: 0)
        }
    }

    private fun defaultStateJson(): String {
        return JSONObject().apply {
            put("worldId", "campfire-village")
            put("timeOfDay", "night")
            put("clockMode", "card")
            put("clock24h", true)
            put("brightness", 92)
            put("oledOrbit", true)
            put("sleepTimerMinutes", 0)
            put("sleepEndsAt", JSONObject.NULL)
            put("sequencerMinutes", 0)
            put("masterVolume", 70)
            put("muted", false)
            put("sounds", buildDefaultSoundsJson("campfire-village"))
            put("lang", "ru")
            put("region", "cis")
            put("isPro", false)
            put("planId", "free")
            put("demoWorldId", JSONObject.NULL)
            put("demoEndsAt", JSONObject.NULL)
            put("updatedAt", System.currentTimeMillis())
        }.toString()
    }

    companion object {
        private const val DEMO_DURATION_MS = 15_000L
        private const val CHALLENGE_TTL_MS = 300_000L
    }
}
