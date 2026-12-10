package cz.gopay.reactnative

import android.content.Context
import android.content.ContextWrapper
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cz.gopay.sdk.locales.GopayLocaleStrings
import cz.gopay.sdk.ui.PaymentCardFormTheme
import cz.gopay.sdk.ui.PaymentCardFormValidationDisplay
import java.lang.reflect.Modifier
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The card form's props as `PaymentCardFormProps.kt` turns them into the SDK's types. `fontFamily`
 * with a font name is not here: its lookup runs in React Native's font manager, on a device.
 */
class PaymentCardFormPropsTest {
  /** A Context no test may use: the mappers need one only to look a font up. */
  private val context: Context = ContextWrapper(null)

  private val default = PaymentCardFormTheme()

  /** The theme keys JS checks, without the one that needs a device. */
  private val keys = JsSources.themeKeys - "fontFamily"

  private val limits = JsSources.themeLimits

  private fun theme(vararg values: Pair<String, Any?>) = bridgedTheme(mapOf(*values), context)

  /** The properties of a theme by name, as the JVM stores them. */
  private fun fieldsOf(theme: PaymentCardFormTheme): Map<String, Any?> = PaymentCardFormTheme::class.java.declaredFields
    .filter { !Modifier.isStatic(it.modifiers) && !it.isSynthetic }
    .associate { field ->
      field.isAccessible = true
      field.name to field.get(theme)
    }

  /** A value the mapper takes for [key], different from the SDK's default of that key. */
  private fun sample(key: String): Any = when {
    key.endsWith("Color") -> "#102030"
    key == "labelUppercase" || key == "labelHidden" -> true
    key.endsWith("FontWeight") -> 700.0
    else -> 7.0
  }

  // The theme

  @Test
  fun `no theme, or one with no key, is the SDK's default theme`() {
    assertEquals(default, bridgedTheme(null, context))
    assertEquals(default, bridgedTheme(emptyMap(), context))
  }

  @Test
  fun `the theme of the SDK has the keys JS checks, and its two Android-only ones`() {
    assertEquals(JsSources.themeKeys + setOf("helperTextColor", "helperFontSize"), fieldsOf(default).keys)
  }

  @Test
  fun `each key JS sends sets the SDK's property of that name and no other`() {
    val untouched = fieldsOf(default)
    for (key in keys) {
      val changed = fieldsOf(theme(key to sample(key))).filter { (name, value) -> value != untouched[name] }.keys
      assertEquals("what the key $key changed", setOf(key), changed)
    }
  }

  @Test
  fun `every key at once gives the theme written out`() {
    val sent = bridgedTheme(
      mapOf(
        "labelColor" to "#112233",
        "labelFontSize" to 13.0,
        "labelFontWeight" to 600.0,
        "labelLineHeight" to 18.0,
        "labelUppercase" to true,
        "labelLetterSpacing" to -0.5,
        "labelHidden" to true,
        "inputTextColor" to "#445566",
        "inputFontSize" to 17.0,
        "inputFontWeight" to 500.0,
        "inputHeight" to 48.0,
        "placeholderColor" to "#778899",
        "inputBorderColor" to "#AABBCC",
        "inputBorderWidth" to 2.0,
        "inputBackgroundColor" to "#DDEEFF",
        "inputPaddingVertical" to 10.0,
        "inputPaddingHorizontal" to 14.0,
        "inputBorderRadius" to 8.0,
        "inputErrorBorderColor" to "#FF0000",
        "errorTextColor" to "#EE0000",
        "errorFontSize" to 11.0,
        "errorMinHeight" to 16.0,
        "errorSpacing" to 6.0,
        "groupSpacing" to 20.0,
        "fieldSpacing" to 5.0,
        "formPadding" to 12.5,
        "formBackgroundColor" to "#01020380"
      ),
      context
    )
    assertEquals(
      PaymentCardFormTheme(
        labelColor = Color(0x11, 0x22, 0x33),
        labelFontSize = 13.sp,
        labelFontWeight = 600,
        labelLineHeight = 18.sp,
        labelUppercase = true,
        labelLetterSpacing = (-0.5).sp,
        labelHidden = true,
        inputTextColor = Color(0x44, 0x55, 0x66),
        inputFontSize = 17.sp,
        inputFontWeight = 500,
        inputHeight = 48.dp,
        placeholderColor = Color(0x77, 0x88, 0x99),
        inputBorderColor = Color(0xAA, 0xBB, 0xCC),
        inputBorderWidth = 2.dp,
        inputBackgroundColor = Color(0xDD, 0xEE, 0xFF),
        inputPaddingVertical = 10.dp,
        inputPaddingHorizontal = 14.dp,
        inputBorderRadius = 8.dp,
        inputErrorBorderColor = Color(0xFF, 0x00, 0x00),
        errorTextColor = Color(0xEE, 0x00, 0x00),
        errorFontSize = 11.sp,
        errorMinHeight = 16.dp,
        errorSpacing = 6.dp,
        groupSpacing = 20.dp,
        fieldSpacing = 5.dp,
        formPadding = 12.5.dp,
        formBackgroundColor = Color(0x01, 0x02, 0x03, 0x80)
      ),
      sent
    )
    // The written-out theme leaves no key of JS out.
    assertEquals(keys, fieldsOf(sent).filter { (name, value) -> value != fieldsOf(default)[name] }.keys)
  }

  @Test
  fun `a key of another type, or null, keeps the default and fails nothing`() {
    val wrong: List<Any?> = listOf(null, "7", 7.0, true, listOf(7.0), mapOf("value" to 7.0), "#GGGGGG")
    for (key in keys) {
      for (value in wrong) {
        // A value of the key's own type is the one case that applies.
        if (value != null && value::class == sample(key)::class && value != "7" && value != "#GGGGGG") continue
        assertEquals("$key = $value", default, theme(key to value))
      }
    }
  }

  @Test
  fun `fontFamily of another type keeps the default font without a lookup`() {
    for (value in listOf<Any?>(null, 7.0, true, listOf("Inter"))) {
      assertEquals(default, theme("fontFamily" to value))
    }
  }

  @Test
  fun `a key the theme does not have is ignored`() {
    assertEquals(default, theme("helperTextColor" to "#102030", "helperFontSize" to 7.0, "labelColour" to "#102030"))
  }

  @Test
  fun `a color is #RRGGBB or #RRGGBBAA, in either case, the alpha last`() {
    assertEquals(Color(0x10, 0x20, 0x30, 0xFF), theme("labelColor" to "#102030").labelColor)
    assertEquals(Color(0xAB, 0xCD, 0xEF, 0xFF), theme("labelColor" to "#abcdef").labelColor)
    assertEquals(Color(0xAB, 0xCD, 0xEF, 0xFF), theme("labelColor" to "#ABCDEF").labelColor)
    assertEquals(Color(0x10, 0x20, 0x30, 0x40), theme("labelColor" to "#10203040").labelColor)
    assertEquals(Color(0xFF, 0xFF, 0xFF, 0x00), theme("labelColor" to "#FFFFFF00").labelColor)
    assertEquals(Color(0x00, 0x00, 0x00, 0xFF), theme("labelColor" to "#000000").labelColor)
    // A nullable color of the SDK is set the same way.
    assertEquals(Color(0x10, 0x20, 0x30, 0x40), theme("placeholderColor" to "#10203040").placeholderColor)
  }

  @Test
  fun `a color in another form keeps the default`() {
    val refused = listOf(
      "", "#", "102030", "#123", "#1234", "#12345", "#1234567", "#123456789", "#12345G", "#+12345", "#-1234567",
      " #102030", "#102030 ", "red", "rgb(1,2,3)", "0x102030", "#１２３４５６"
    )
    for (text in refused) {
      assertEquals("labelColor = '$text'", default, theme("labelColor" to text))
    }
  }

  @Test
  fun `a length is taken from 0 to the limit of JS and skipped outside it`() {
    val limit = limits.getValue("length")
    assertEquals(0.dp, theme("inputBorderWidth" to 0.0).inputBorderWidth)
    assertEquals(limit.dp, theme("inputBorderWidth" to limit).inputBorderWidth)
    assertEquals(0.5.dp, theme("inputBorderWidth" to 0.5).inputBorderWidth)
    for (value in listOf(-0.001, -1.0, limit + 0.001, 1e9, Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) {
      assertEquals("inputBorderWidth = $value", default, theme("inputBorderWidth" to value))
    }
    // A length the SDK has no default for stays unset.
    assertNull(theme("inputHeight" to limit + 1).inputHeight)
    assertEquals(0.dp, theme("inputHeight" to 0.0).inputHeight)
  }

  @Test
  fun `a font size is taken above 0 up to the limit of JS`() {
    val limit = limits.getValue("fontSize")
    assertEquals(limit.sp, theme("inputFontSize" to limit).inputFontSize)
    assertEquals(0.5.sp, theme("inputFontSize" to 0.5).inputFontSize)
    for (value in listOf(0.0, -1.0, limit + 0.001, Double.NaN, Double.POSITIVE_INFINITY)) {
      assertEquals("inputFontSize = $value", default, theme("inputFontSize" to value))
    }
  }

  @Test
  fun `a line height is taken above 0 up to its own limit`() {
    val limit = limits.getValue("lineHeight")
    assertTrue(limit > limits.getValue("fontSize"))
    assertEquals(limit.sp, theme("labelLineHeight" to limit).labelLineHeight)
    for (value in listOf(0.0, -1.0, limit + 0.001, Double.NaN)) {
      assertNull("labelLineHeight = $value", theme("labelLineHeight" to value).labelLineHeight)
    }
  }

  @Test
  fun `a letter spacing is taken between the limits of JS, negative too`() {
    val limit = limits.getValue("letterSpacing")
    assertEquals(limit.sp, theme("labelLetterSpacing" to limit).labelLetterSpacing)
    assertEquals((-limit).sp, theme("labelLetterSpacing" to -limit).labelLetterSpacing)
    assertEquals(0.sp, theme("labelLetterSpacing" to 0.0).labelLetterSpacing)
    for (value in listOf(limit + 0.001, -limit - 0.001, Double.NaN, Double.NEGATIVE_INFINITY)) {
      assertNull("labelLetterSpacing = $value", theme("labelLetterSpacing" to value).labelLetterSpacing)
    }
  }

  @Test
  fun `a weight is a CSS weight from 100 to 900`() {
    assertEquals(100, theme("labelFontWeight" to 100.0).labelFontWeight)
    assertEquals(900, theme("labelFontWeight" to 900.0).labelFontWeight)
    assertEquals(700, theme("inputFontWeight" to 700.0).inputFontWeight)
    for (value in listOf(99.0, 900.5, 0.0, -400.0, Double.NaN)) {
      assertEquals("labelFontWeight = $value", default.labelFontWeight, theme("labelFontWeight" to value).labelFontWeight)
      assertNull("inputFontWeight = $value", theme("inputFontWeight" to value).inputFontWeight)
    }
  }

  @Test
  fun `a number arrives as any Number and is read as one`() {
    assertEquals(7.dp, theme("formPadding" to 7).formPadding)
    assertEquals(7.dp, theme("formPadding" to 7L).formPadding)
    assertEquals(7.dp, theme("formPadding" to 7f).formPadding)
  }

  @Test
  fun `a flag is taken as true and as false`() {
    assertEquals(true, theme("labelHidden" to true).labelHidden)
    assertEquals(false, theme("labelHidden" to false).labelHidden)
    assertEquals(true, theme("labelUppercase" to true).labelUppercase)
  }

  @Test
  fun `a key that does not fit leaves the keys beside it applied`() {
    val sent = theme("labelColor" to "#102030", "inputBorderWidth" to -1.0, "labelHidden" to "yes", "formPadding" to 9.0)
    assertEquals(default.copy(labelColor = Color(0x10, 0x20, 0x30), formPadding = 9.dp), sent)
  }

  // The strings

  private val strings: Map<String, Any?> = JsSources.localeKeys.associateWith { "text of $it" }

  @Test
  fun `the strings of the SDK have the keys JS lists`() {
    val properties = GopayLocaleStrings::class.java.declaredFields
      .filter { !Modifier.isStatic(it.modifiers) && !it.isSynthetic }
      .map { it.name }
      .toSet()
    assertEquals(JsSources.localeKeys, properties)
  }

  @Test
  fun `a complete set gives each string to the SDK's property of its name`() {
    val sent = bridgedLocaleStrings(strings)!!
    for (field in GopayLocaleStrings::class.java.declaredFields.filter { !Modifier.isStatic(it.modifiers) }) {
      field.isAccessible = true
      assertEquals("text of ${field.name}", field.get(sent))
    }
  }

  @Test
  fun `a set with any key missing, null or of another type is none`() {
    for (key in JsSources.localeKeys) {
      assertNull("without $key", bridgedLocaleStrings(strings - key))
      assertNull("$key null", bridgedLocaleStrings(strings + (key to null)))
      assertNull("$key a number", bridgedLocaleStrings(strings + (key to 7.0)))
    }
    assertNull(bridgedLocaleStrings(null))
    assertNull(bridgedLocaleStrings(emptyMap()))
  }

  @Test
  fun `an empty string is a string, and iOS's screenCaptureNotice is ignored`() {
    assertEquals("", bridgedLocaleStrings(strings + ("pay" to ""))?.pay)
    assertEquals(bridgedLocaleStrings(strings), bridgedLocaleStrings(strings + ("screenCaptureNotice" to "Recording")))
    assertEquals(bridgedLocaleStrings(strings), bridgedLocaleStrings(strings + ("screenCaptureNotice" to 7)))
  }

  @Test
  fun `asStringMap takes a map with any keys and nothing else`() {
    assertEquals(mapOf("a" to 1, "2" to null), mapOf("a" to 1, 2 to null).asStringMap())
    assertEquals(emptyMap<String, Any?>(), emptyMap<Any, Any>().asStringMap())
    assertNull(null.asStringMap())
    assertNull("strings".asStringMap())
    assertNull(listOf("a" to 1).asStringMap())
    assertNull(7.asStringMap())
  }

  // The validation display

  @Test
  fun `validation is the SDK's display of that name, hidden for anything else`() {
    assertEquals(PaymentCardFormValidationDisplay.HIDDEN, bridgedValidation("hidden"))
    assertEquals(PaymentCardFormValidationDisplay.LIVE, bridgedValidation("live"))
    assertEquals(PaymentCardFormValidationDisplay.ON_SUBMIT, bridgedValidation("onSubmit"))
    for (value in listOf(null, "", "LIVE", "onsubmit", "ON_SUBMIT", "always")) {
      assertEquals(value, PaymentCardFormValidationDisplay.HIDDEN, bridgedValidation(value))
    }
    assertNotEquals(PaymentCardFormValidationDisplay.HIDDEN, PaymentCardFormValidationDisplay.LIVE)
    assertEquals(3, PaymentCardFormValidationDisplay.values().size)
  }
}
