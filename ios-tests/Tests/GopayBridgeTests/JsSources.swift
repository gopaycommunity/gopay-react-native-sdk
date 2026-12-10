import Foundation
import XCTest

// What the JS layer of the package declares, read from its sources: the tests hold the Swift of the
// bridge to the names JS uses, so a key misspelled on either side fails a test instead of reaching
// an app as a missing property. The simulator reads the files of the Mac it runs on.

enum JsSources {
  /// The repository root, four folders above this file.
  private static let root = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

  private static func read(_ path: String) -> String {
    let url = root.appendingPathComponent(path)
    guard let text = try? String(contentsOf: url, encoding: .utf8) else {
      fatalError("\(url.path) cannot be read; the tests need the repository they are part of")
    }
    return text
  }

  private static let models = read("src/models.ts")
  private static let cardForm = read("src/cardForm.ts")
  private static let envelope = read("src/envelope.ts")
  private static let gopayError = read("src/GopayError.ts")

  /// Every match of `pattern` in `text`, as its capture groups.
  private static func matches(_ pattern: String, in text: String, options: NSRegularExpression.Options = []) -> [[String]] {
    // swiftlint:disable:next force_try
    let regex = try! NSRegularExpression(pattern: pattern, options: options)
    let whole = NSRange(text.startIndex..., in: text)
    return regex.matches(in: text, range: whole).map { match in
      (1..<match.numberOfRanges).map { index in
        Range(match.range(at: index), in: text).map { String(text[$0]) } ?? ""
      }
    }
  }

  /// The part of `source` after `start` up to the next `end`.
  private static func block(_ source: String, from start: String, to end: String) -> String {
    guard let from = source.range(of: start),
          let to = source.range(of: end, range: from.upperBound..<source.endIndex)
    else { fatalError("'\(start)' not found in the JS sources") }
    return String(source[from.upperBound..<to.lowerBound])
  }

  private static func quoted(_ text: String) -> Set<String> {
    let values = Set(matches("'([^']+)'", in: text).map { $0[0] })
    precondition(!values.isEmpty, "no quoted value found")
    return values
  }

  /// The properties of `export interface <name>` of `source`, each with whether it is optional.
  private static func properties(of name: String, in source: String) -> [String: Bool] {
    let body = block(source, from: "export interface \(name) {\n", to: "\n}")
    let found = matches("^  (?:readonly )?(\\w+)(\\??):", in: body, options: .anchorsMatchLines)
    precondition(!found.isEmpty, "interface \(name) has no properties")
    return Dictionary(uniqueKeysWithValues: found.map { ($0[0], $0[1] == "?") })
  }

  /// The properties of a model of `src/models.ts`, each with whether JS declares it optional.
  static func model(_ name: String) -> [String: Bool] { properties(of: name, in: models) }

  /// The fields of the envelope's error, `NativeError` of `src/envelope.ts`.
  static var nativeError: [String: Bool] { properties(of: "NativeError", in: envelope) }

  /// The fields of `GopayGatewayError` of `src/GopayError.ts`.
  static var gatewayError: [String: Bool] { properties(of: "GopayGatewayError", in: gopayError) }

  /// The values of the string union `export type <name>` of `src/models.ts`.
  static func union(_ name: String) -> Set<String> {
    quoted(block(models, from: "export type \(name) =", to: ";"))
  }

  /// `GOPAY_ERROR_CODES` of `src/GopayError.ts`.
  static var errorCodes: Set<String> {
    quoted(block(gopayError, from: "export const GOPAY_ERROR_CODES = [", to: "] as const"))
  }

  /// `GOPAY_LOCALE_STRINGS_KEYS` of `src/cardForm.ts`.
  static var localeKeys: Set<String> {
    quoted(block(cardForm, from: "export const GOPAY_LOCALE_STRINGS_KEYS = [", to: "] as const"))
  }

  /// The theme keys JS checks, the keys of `CHECKS` in `src/cardForm.ts`.
  static var themeKeys: Set<String> {
    let body = block(cardForm, from: "const CHECKS: Record<keyof PaymentCardFormTheme, Check> = {", to: "\n};")
    let keys = Set(matches("^  (\\w+): ", in: body, options: .anchorsMatchLines).map { $0[0] })
    precondition(!keys.isEmpty, "CHECKS has no keys")
    return keys
  }

  /// `PAYMENT_CARD_FORM_THEME_LIMITS` of `src/cardForm.ts`, by name.
  static var themeLimits: [String: Double] {
    let body = block(cardForm, from: "export const PAYMENT_CARD_FORM_THEME_LIMITS = {", to: "} as const")
    let limits = matches("(\\w+): (\\d+)", in: body).map { ($0[0], Double($0[1])!) }
    precondition(!limits.isEmpty, "PAYMENT_CARD_FORM_THEME_LIMITS has no entries")
    return Dictionary(uniqueKeysWithValues: limits)
  }
}
