package cz.gopay.reactnative

import java.io.File

// What the JS layer of the package declares, read from its sources: the tests hold the Kotlin of the
// bridge to the names JS uses, so a key misspelled on either side fails a test instead of reaching
// an app as a missing property.

internal object JsSources {
  /** The repository root: the folder above the module that has `src/models.ts`. */
  private val root: File = generateSequence(File("").absoluteFile) { it.parentFile }
    .firstOrNull { File(it, "src/models.ts").isFile }
    ?: error("src/models.ts not found above ${File("").absolutePath}")

  private fun read(path: String) = File(root, path).readText()

  private val models = read("src/models.ts")
  private val cardForm = read("src/cardForm.ts")
  private val envelope = read("src/envelope.ts")
  private val gopayError = read("src/GopayError.ts")

  /** The properties of `export interface <name>` of [source], each with whether it is optional. */
  private fun properties(source: String, name: String): Map<String, Boolean> {
    val body = Regex("""export interface $name \{\n(.*?)\n\}""", RegexOption.DOT_MATCHES_ALL)
      .find(source)?.groupValues?.get(1) ?: error("no interface $name in the JS sources")
    val found = Regex("""^  (?:readonly )?(\w+)(\??):""", RegexOption.MULTILINE).findAll(body)
      .associate { it.groupValues[1] to (it.groupValues[2] == "?") }
    check(found.isNotEmpty()) { "interface $name has no properties" }
    return found
  }

  /** The properties of a model of `src/models.ts`, each with whether JS declares it optional. */
  fun model(name: String): Map<String, Boolean> = properties(models, name)

  /** The fields of the envelope's error, `NativeError` of `src/envelope.ts`. */
  val nativeError: Map<String, Boolean> get() = properties(envelope, "NativeError")

  /** The fields of `GopayGatewayError` of `src/GopayError.ts`. */
  val gatewayError: Map<String, Boolean> get() = properties(gopayError, "GopayGatewayError")

  /** The values of the string union `export type <name>` of `src/models.ts`. */
  fun union(name: String): Set<String> {
    val body = Regex("""export type $name =(.*?);""", RegexOption.DOT_MATCHES_ALL)
      .find(models)?.groupValues?.get(1) ?: error("no type $name in src/models.ts")
    val values = Regex("""'([^']+)'""").findAll(body).map { it.groupValues[1] }.toSet()
    check(values.isNotEmpty()) { "type $name has no values" }
    return values
  }

  /** `GOPAY_ERROR_CODES` of `src/GopayError.ts`. */
  val errorCodes: Set<String> get() = quoted(gopayError, "export const GOPAY_ERROR_CODES = [", "] as const")

  /** `GOPAY_LOCALE_STRINGS_KEYS` of `src/cardForm.ts`. */
  val localeKeys: Set<String> get() = quoted(cardForm, "export const GOPAY_LOCALE_STRINGS_KEYS = [", "] as const")

  /** The theme keys JS checks, the keys of `CHECKS` in `src/cardForm.ts`. */
  val themeKeys: Set<String> get() {
    val body = block(cardForm, "const CHECKS: Record<keyof PaymentCardFormTheme, Check> = {", "\n};")
    val keys = Regex("""^  (\w+): """, RegexOption.MULTILINE).findAll(body).map { it.groupValues[1] }.toSet()
    check(keys.isNotEmpty()) { "CHECKS has no keys" }
    return keys
  }

  /** `PAYMENT_CARD_FORM_THEME_LIMITS` of `src/cardForm.ts`, by name. */
  val themeLimits: Map<String, Double> get() {
    val body = block(cardForm, "export const PAYMENT_CARD_FORM_THEME_LIMITS = {", "} as const")
    val limits = Regex("""(\w+): (\d+)""").findAll(body).associate { it.groupValues[1] to it.groupValues[2].toDouble() }
    check(limits.isNotEmpty()) { "PAYMENT_CARD_FORM_THEME_LIMITS has no entries" }
    return limits
  }

  private fun block(source: String, start: String, end: String): String {
    val from = source.indexOf(start)
    check(from >= 0) { "'$start' not found in the JS sources" }
    val to = source.indexOf(end, from)
    check(to > from) { "'$start' has no end in the JS sources" }
    return source.substring(from + start.length, to)
  }

  private fun quoted(source: String, start: String, end: String): Set<String> {
    val values = Regex("""'([^']+)'""").findAll(block(source, start, end)).map { it.groupValues[1] }.toSet()
    check(values.isNotEmpty()) { "'$start' lists nothing" }
    return values
  }
}
