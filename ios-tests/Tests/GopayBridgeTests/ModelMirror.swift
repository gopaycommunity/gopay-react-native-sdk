import Foundation
import XCTest

// Compares a model of the native SDK with the dictionary the bridge makes of it, property by
// property. The names come from the SDK's type (its stored properties) and from the JS interface of
// the same name, not from a list in the tests: the bridge has to use the name both of them use.

/// Properties of the SDK that never cross.
let neverSent: [String: Set<String>] = ["PaymentDetails": ["paymentSecret"]]

/// Properties of the SDK that are computed, which a mirror does not show; each test reads them itself.
let computed: [String: Set<String>] = ["PaymentOutcome": ["charge"]]

/// `value` without its Optional, or nil for `.none`.
func unwrapped(_ value: Any) -> Any? {
  let mirror = Mirror(reflecting: value)
  guard mirror.displayStyle == .optional else { return value }
  return mirror.children.first?.value
}

/// The stored properties of `model` by name, a nil one included.
func properties(of model: Any) -> [String: Any?] {
  var found: [String: Any?] = [:]
  for child in Mirror(reflecting: model).children {
    guard let name = child.label else { continue }
    found[name] = unwrapped(child.value)
  }
  return found
}

/// Fails unless `sent` is `model` as JS is to see it: an entry under the SDK's name for every
/// property that has a value, none for a nil and none for a property of `neverSent`, nothing else;
/// a String, Bool or Int as it is, an enum as its raw value, a nested model the same way. The names
/// are also those of the JS interface called as the type, and every property JS declares without
/// `?` is there.
func assertMirrors(_ model: Any, _ sent: [String: Any], path: String? = nil, file: StaticString = #filePath, line: UInt = #line) {
  let type = String(describing: Swift.type(of: model))
  let path = path ?? type
  let hidden = neverSent[type] ?? []
  let extra = computed[type] ?? []
  let stored = properties(of: model)
  XCTAssertFalse(stored.isEmpty, "\(type) has no properties to compare", file: file, line: line)

  var expected = Set<String>()
  for (name, value) in stored {
    if hidden.contains(name) {
      XCTAssertNil(sent[name], "\(path).\(name) must never cross the bridge", file: file, line: line)
      continue
    }
    guard let value else {
      XCTAssertNil(sent[name], "\(path).\(name) is nil and must have no entry", file: file, line: line)
      continue
    }
    expected.insert(name)
    guard let entry = sent[name] else {
      XCTFail("\(path).\(name) has no entry, the bridge sent \(sent.keys.sorted())", file: file, line: line)
      continue
    }
    switch value {
    case let text as String:
      XCTAssertEqual(entry as? String, text, "\(path).\(name)", file: file, line: line)
    case let flag as Bool:
      XCTAssertEqual(entry as? Bool, flag, "\(path).\(name)", file: file, line: line)
    case let number as Int:
      XCTAssertEqual(entry as? Int, number, "\(path).\(name)", file: file, line: line)
    case let raw as any RawRepresentable:
      XCTAssertEqual(entry as? String, raw.rawValue as? String, "\(path).\(name) is sent as the raw value", file: file, line: line)
    default:
      guard let nested = entry as? [String: Any] else {
        XCTFail("\(path).\(name) is sent as a dictionary", file: file, line: line)
        continue
      }
      assertMirrors(value, nested, path: "\(path).\(name)", file: file, line: line)
    }
  }
  XCTAssertEqual(Set(sent.keys).subtracting(extra), expected, "the entries of \(path)", file: file, line: line)

  let js = JsSources.model(type)
  XCTAssertEqual(
    Set(js.keys), Set(stored.keys).subtracting(hidden).union(extra),
    "the properties of \(type) in the SDK and in src/models.ts", file: file, line: line
  )
  for (name, optional) in js where !optional {
    XCTAssertNotNil(sent[name], "\(path).\(name) is required in src/models.ts and has no entry", file: file, line: line)
  }
}

/// Every String anywhere in `value`, the keys of its dictionaries included.
func strings(in value: Any) -> [String] {
  if let text = value as? String { return [text] }
  if let dictionary = value as? [String: Any] {
    return dictionary.flatMap { [$0.key] + strings(in: $0.value) }
  }
  if let array = value as? [Any] { return array.flatMap(strings(in:)) }
  return []
}

/// `dictionary` as an `NSDictionary`, to compare two of them whole.
func whole(_ dictionary: [String: Any]) -> NSDictionary { dictionary as NSDictionary }
