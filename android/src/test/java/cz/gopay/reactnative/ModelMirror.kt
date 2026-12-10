package cz.gopay.reactnative

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail

// Compares a model of the native SDK with the map the bridge makes of it, property by property.
// The names come from the SDK's class (its getters) and from the JS interface of the same name, not
// from a list in the tests: the bridge has to use the name both of them use.

/** Properties of the SDK that never cross: the secret, and deprecated second names of a property. */
internal val NEVER_SENT: Map<String, Set<String>> = mapOf(
  "PaymentDetails" to setOf("paymentSecret", "gwUrl")
)

/** The Kotlin properties of [model], by name: its getters, as Java sees them. */
internal fun propertiesOf(model: Any): Map<String, Any?> = model.javaClass.declaredMethods
  .filter { it.parameterCount == 0 && it.name.startsWith("get") && it.name.length > 3 && !it.isSynthetic }
  .associate { getter ->
    getter.isAccessible = true
    getter.name.removePrefix("get").replaceFirstChar { it.lowercase() } to getter.invoke(model)
  }

/**
 * Fails unless [sent] is [model] as JS is to see it: an entry under the SDK's name for every property
 * that has a value, none for a null and none for a property of [NEVER_SENT], nothing else; a String
 * or Boolean as it is, a Long as a Double, an enum as its name, a nested model the same way. The
 * names are also those of the JS interface called as the class, and every property JS declares
 * without `?` is there.
 */
internal fun assertMirrors(model: Any, sent: Map<String, Any?>, path: String = model.javaClass.simpleName) {
  val type = model.javaClass.simpleName
  val neverSent = NEVER_SENT[type].orEmpty()
  val properties = propertiesOf(model)
  assertTrue("$type has no properties to compare", properties.isNotEmpty())

  val expected = mutableSetOf<String>()
  for ((name, value) in properties) {
    if (name in neverSent) {
      assertFalse("$path.$name must never cross the bridge", sent.containsKey(name))
      continue
    }
    if (value == null) {
      assertFalse("$path.$name is null and must have no entry", sent.containsKey(name))
      continue
    }
    expected += name
    assertTrue("$path.$name has no entry, the bridge sent ${sent.keys}", sent.containsKey(name))
    val entry = sent[name]
    when (value) {
      is String, is Boolean -> assertEquals("$path.$name", value, entry)
      is Long -> assertEquals("$path.$name is sent as a Double", value.toDouble(), entry)
      is Enum<*> -> assertEquals("$path.$name is sent as the enum's name", value.name, entry)
      else -> {
        assertTrue("$path.$name is sent as a map", entry is Map<*, *>)
        @Suppress("UNCHECKED_CAST")
        assertMirrors(value, entry as Map<String, Any?>, "$path.$name")
      }
    }
  }
  assertEquals("the entries of $path", expected, sent.keys)

  val js = JsSources.model(type)
  assertEquals("the properties of $type in the SDK and in src/models.ts", js.keys, properties.keys - neverSent)
  for ((name, optional) in js) {
    if (!optional && !sent.containsKey(name)) fail("$path.$name is required in src/models.ts and has no entry")
  }
}

/** Every String anywhere in [value], the keys of its maps included. */
internal fun stringsIn(value: Any?): List<String> = when (value) {
  is String -> listOf(value)
  is Map<*, *> -> value.entries.flatMap { stringsIn(it.key) + stringsIn(it.value) }
  is Iterable<*> -> value.flatMap(::stringsIn)
  else -> emptyList()
}
