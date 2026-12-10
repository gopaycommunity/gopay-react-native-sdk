package cz.gopay.reactnative

import cz.gopay.sdk.config.GopayEnvironment
import cz.gopay.sdk.exception.ErrorCallback
import cz.gopay.sdk.exception.GopayErrorCodes
import cz.gopay.sdk.exception.GopayGatewayError
import cz.gopay.sdk.exception.GopaySDKException
import cz.gopay.sdk.exception.HttpErrorContext
import cz.gopay.sdk.model.ChallengePreference
import cz.gopay.sdk.model.ChargePaymentResponse
import cz.gopay.sdk.model.ChargeState
import cz.gopay.sdk.session.AwaitChargeOptions
import cz.gopay.sdk.session.ThreeDSMode
import java.lang.reflect.Modifier
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** The envelope, the error it carries and what the module makes of JS's config and options. */
class ModuleConvertersTest {
  private val charge = ChargePaymentResponse(id = "charge-1", state = ChargeState.FAILED, failReason = "DECLINED")

  /** Every code the linked native SDK declares, read from its `GopayErrorCodes`. */
  private val sdkCodes: Set<String> = GopayErrorCodes::class.java.declaredFields
    .filter { Modifier.isStatic(it.modifiers) && it.type == String::class.java }
    .map { it.get(null) as String }
    .toSet()

  /** A record as Expo fills it from JS: [fields] set by name, the others at their defaults. */
  private fun <T : Any> T.filled(vararg fields: Pair<String, Any?>): T = apply {
    for ((name, value) in fields) {
      val field = javaClass.getDeclaredField(name)
      field.isAccessible = true
      field.set(this, value)
    }
  }

  private val strings = JsSources.localeKeys.associateWith { "text of $it" }

  // The envelope

  @Test
  fun `a result crosses as result, null included`() {
    assertEquals(mapOf("result" to "payment-1"), envelope { "payment-1" })
    assertEquals(mapOf<String, Any?>("result" to null), envelope { null })
    assertEquals(mapOf("result" to false), envelope { false })
  }

  @Test
  fun `an SDK error crosses as error, with only its code and message when it has no more`() {
    val sent = envelope { throw GopaySDKException(code = "AUTH_013", message = "closed") }
    assertEquals(mapOf("error" to mapOf("code" to "AUTH_013", "message" to "closed")), sent)
  }

  @Test
  fun `an SDK error crosses with every field JS reads`() {
    val error = GopaySDKException(
      code = "PAYMENT_006",
      message = "declined",
      httpContext = HttpErrorContext(
        statusCode = 402,
        responseBody = "{\"secret\":\"body-that-stays-native\"}",
        requestUrl = "https://gw.example/charge",
        requestMethod = "POST",
        gatewayError = GopayGatewayError(error = "declined", message = "Card declined", detail = "by issuer")
      ),
      additionalData = mapOf("internal" to "data-that-stays-native"),
      chargeState = charge
    )
    val sent = error.bridged()
    assertEquals(
      mapOf(
        "code" to "PAYMENT_006",
        "message" to "declined",
        "httpStatus" to 402,
        "chargeState" to charge.bridged(),
        "gatewayError" to mapOf("error" to "declined", "message" to "Card declined", "detail" to "by issuer")
      ),
      sent
    )
    // The names are those of NativeError and GopayGatewayError in JS.
    assertEquals(JsSources.nativeError.keys, sent.keys)
    assertEquals(JsSources.gatewayError.keys, (sent["gatewayError"] as Map<*, *>).keys)
    assertEquals(setOf("code", "message"), JsSources.nativeError.filterValues { optional -> !optional }.keys)
    // The response body, the request and additionalData stay native.
    assertTrue(stringsIn(sent).none { it.contains("stays-native") || it.contains("gw.example") })
  }

  @Test
  fun `an HTTP error without a gateway body has its status and no gatewayError`() {
    val sent = GopaySDKException(code = "NETWORK_003", message = "server", httpContext = HttpErrorContext(statusCode = 503)).bridged()
    assertEquals(mapOf("code" to "NETWORK_003", "message" to "server", "httpStatus" to 503), sent)
  }

  @Test
  fun `a gateway body with one field crosses with that field only`() {
    val context = HttpErrorContext(statusCode = 400, gatewayError = GopayGatewayError(message = "Bad request"))
    val sent = GopaySDKException(code = "NETWORK_002", message = "client", httpContext = context).bridged()
    assertEquals(mapOf("message" to "Bad request"), sent["gatewayError"])
  }

  @Test
  fun `what is not an SDK error is thrown on, not dressed up as one`() {
    val failure = IllegalStateException("not the SDK's")
    try {
      envelope { throw failure }
      fail("the envelope swallowed the exception")
    } catch (e: IllegalStateException) {
      assertSame(failure, e)
    }
  }

  @Test
  fun `every code of the native SDK crosses as it is`() {
    assertTrue(sdkCodes.isNotEmpty())
    for (code in sdkCodes) {
      val sent = envelope { throw GopaySDKException(code = code, message = "message of $code") }
      assertEquals(mapOf("error" to mapOf("code" to code, "message" to "message of $code")), sent)
    }
  }

  @Test
  fun `the codes of the native SDK are the ones JS lists`() {
    assertEquals(JsSources.errorCodes, sdkCodes)
  }

  @Test
  fun `the bridge's own errors use codes of the SDK`() {
    assertTrue(GopayErrorCodes.AUTH_PAYMENT_SESSION_CLOSED in JsSources.errorCodes)
    assertEquals("AUTH_013", GopayErrorCodes.AUTH_PAYMENT_SESSION_CLOSED)
    assertEquals("VALIDATION_007", GopayErrorCodes.VALIDATION_INVALID_INPUT)
  }

  // Milliseconds and the challenge preference

  @Test
  fun `milliseconds from JS stay positive when positive and are refused by the SDK otherwise`() {
    assertEquals(1L, millis(0.2))
    assertEquals(1L, millis(1.0))
    assertEquals(1501L, millis(1500.2))
    assertEquals(30_000L, millis(30_000.0))
    assertEquals(0L, millis(0.0))
    assertEquals(0L, millis(-0.5))
    assertEquals(-5L, millis(-5.5))
    assertEquals(0L, millis(Double.NaN))
    assertEquals(Long.MAX_VALUE, millis(Double.POSITIVE_INFINITY))
    assertEquals(Long.MAX_VALUE, millis(1e300))
    assertEquals(Long.MIN_VALUE, millis(Double.NEGATIVE_INFINITY))
  }

  @Test
  fun `each challenge preference of JS is the SDK's of that name, anything else none`() {
    assertEquals(JsSources.union("ChallengePreference"), ChallengePreference.values().map { it.name }.toSet())
    for (value in JsSources.union("ChallengePreference")) {
      assertEquals(value, challengePreferenceOf(value)?.name)
    }
    assertNull(challengePreferenceOf(null))
    assertNull(challengePreferenceOf(""))
    assertNull(challengePreferenceOf("auto"))
    assertNull(challengePreferenceOf("NOT_ONE"))
  }

  // The config

  @Test
  fun `a config with nothing set is sandbox with the 30 s timeout and nothing else`() {
    val config = NativeConfig().gopayConfig(null)
    assertEquals(GopayEnvironment.SANDBOX, config.environment)
    assertEquals(30_000L, config.requestTimeoutMs)
    assertNull(config.clientId)
    assertNull(config.shareableKey)
    assertNull(config.locale)
    assertNull(config.errorCallback)
    assertEquals(false, config.debugLoggingEnabled)
    assertEquals(emptyMap<String, Any>(), config.customLocales)
  }

  @Test
  fun `a config passes each field to the SDK's config under its name`() {
    val callback = ErrorCallback { }
    val config = NativeConfig().filled(
      "environment" to "production",
      "clientId" to "client-1",
      "shareableKey" to "key-1",
      "debugLoggingEnabled" to true,
      "locale" to "sk",
      "requestTimeoutMs" to 12_345.0
    ).gopayConfig(callback)
    assertEquals(GopayEnvironment.PRODUCTION, config.environment)
    assertEquals("client-1", config.clientId)
    assertEquals("key-1", config.shareableKey)
    assertEquals(true, config.debugLoggingEnabled)
    assertEquals("sk", config.locale)
    assertEquals(12_345L, config.requestTimeoutMs)
    assertSame(callback, config.errorCallback)
  }

  @Test
  fun `a development config carries its base URL`() {
    val config = NativeConfig()
      .filled("environment" to "development", "baseUrl" to "https://gw.dev.example/api/")
      .gopayConfig(null)
    assertTrue(config.environment is GopayEnvironment.DEVELOPMENT)
    assertEquals("https://gw.dev.example/api/", config.baseUrl)
  }

  @Test
  fun `a development config the SDK refuses is its CONFIG_006 in the envelope`() {
    for (baseUrl in listOf(null, "", "ftp://gw.dev.example/", "https://user:password@gw.dev.example/")) {
      val sent = envelope {
        NativeConfig().filled("environment" to "development", "baseUrl" to baseUrl).gopayConfig(null)
      }
      assertEquals("baseUrl = $baseUrl", "CONFIG_006", (sent["error"] as Map<*, *>)["code"])
    }
  }

  @Test
  fun `an environment the bridge does not know is sandbox, never production`() {
    for (environment in listOf("", "Production", "PRODUCTION", "prod", "live")) {
      assertEquals(environment, GopayEnvironment.SANDBOX, NativeConfig().filled("environment" to environment).gopayConfig(null).environment)
    }
  }

  @Test
  fun `custom locales keep each complete set under its code and skip the others`() {
    val config = NativeConfig().filled(
      "customLocales" to mapOf(
        "sk" to strings,
        "hu-HU" to strings + ("screenCaptureNotice" to "ignored on Android"),
        "missing" to strings - "pay",
        "wrongType" to strings + ("pay" to 7),
        "notAMap" to "strings",
        "none" to null
      )
    ).gopayConfig(null)
    assertEquals(setOf("sk", "hu-HU"), config.customLocales.keys)
    assertEquals(bridgedLocaleStrings(strings), config.customLocales["sk"])
    assertEquals("text of pay", config.customLocales["hu-HU"]?.pay)
  }

  // The options of awaitChargeState

  @Test
  fun `await options with nothing set are the SDK's defaults, automatic, without callbacks or an Activity`() {
    val options = NativeAwaitChargeOptions().awaitChargeOptions(null, null)
    assertEquals(AwaitChargeOptions(), options)
    assertEquals(AwaitChargeOptions.DEFAULT_INTERVAL_MS, options.intervalMs)
    assertEquals(AwaitChargeOptions.DEFAULT_INITIAL_TIMEOUT_MS, options.initialTimeoutMs)
    assertEquals(ThreeDSMode.AUTOMATIC, options.threeDSMode)
    assertNull(options.returnUrl)
    assertNull(options.activity)
    assertNull(options.onStateChange)
    assertNull(options.onActionRequired)
  }

  @Test
  fun `await options pass the times in milliseconds, the mode, the return URL and the callbacks`() {
    val onStateChange: (ChargePaymentResponse) -> Unit = { }
    val onActionRequired: (String) -> Unit = { }
    val options = NativeAwaitChargeOptions().filled(
      "intervalMs" to 250.5,
      "initialTimeoutMs" to 60_000.0,
      "threeDSMode" to "manual",
      "returnUrl" to "myapp://3ds"
    ).awaitChargeOptions(onStateChange, onActionRequired)
    assertEquals(251L, options.intervalMs)
    assertEquals(60_000L, options.initialTimeoutMs)
    assertEquals(ThreeDSMode.MANUAL, options.threeDSMode)
    assertEquals("myapp://3ds", options.returnUrl)
    assertSame(onStateChange, options.onStateChange)
    assertSame(onActionRequired, options.onActionRequired)
    assertNull(options.activity)
  }

  @Test
  fun `await options hand a time that is not positive to the SDK as it is, for its VALIDATION_007`() {
    val options = NativeAwaitChargeOptions()
      .filled("intervalMs" to 0.0, "initialTimeoutMs" to -1.0)
      .awaitChargeOptions(null, null)
    assertEquals(0L, options.intervalMs)
    assertEquals(-1L, options.initialTimeoutMs)
  }

  @Test
  fun `each 3DS mode of JS is the SDK's, and another one is VALIDATION_007 instead of automatic`() {
    assertEquals(setOf("automatic", "manual"), JsSources.union("ThreeDSMode"))
    assertEquals(
      ThreeDSMode.AUTOMATIC,
      NativeAwaitChargeOptions().filled("threeDSMode" to "automatic").awaitChargeOptions(null, null).threeDSMode
    )
    for (mode in listOf("", "MANUAL", "Automatic", "none")) {
      val sent = envelope { NativeAwaitChargeOptions().filled("threeDSMode" to mode).awaitChargeOptions(null, null) }
      assertEquals(mode, "VALIDATION_007", (sent["error"] as Map<*, *>)["code"])
    }
  }
}
