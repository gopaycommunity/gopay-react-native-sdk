import GopaySDK
import SwiftUI
import UIKit
import XCTest

@testable import GopayBridge

/// The card form's props as `PaymentCardFormProps.swift` turns them into the SDK's types.
final class PaymentCardFormPropsTests: XCTestCase {
  private let untouched = PaymentCardFormTheme()
  private let keys = JsSources.themeKeys
  private let limits = JsSources.themeLimits

  private func theme(_ values: [String: Any]) -> PaymentCardFormTheme {
    PaymentCardFormTheme(bridged: values)
  }

  private func rgba(_ red: Int, _ green: Int, _ blue: Int, _ alpha: Int = 255) -> Color {
    Color(.sRGB, red: Double(red) / 255, green: Double(green) / 255, blue: Double(blue) / 255, opacity: Double(alpha) / 255)
  }

  /// The properties of a theme by name, each as a value two themes can be compared by.
  private func fields(of theme: PaymentCardFormTheme) -> [String: String] {
    properties(of: theme).mapValues { value in value.map { String(describing: $0) } ?? "nil" }
  }

  /// The names of the properties in which `theme` differs from the SDK's default.
  private func changed(in theme: PaymentCardFormTheme) -> Set<String> {
    let before = fields(of: untouched)
    return Set(fields(of: theme).filter { before[$0.key] != $0.value }.keys)
  }

  /// A value the mapper takes for `key`, different from the SDK's default of that key.
  private func sample(_ key: String) -> Any {
    if key == "fontFamily" { return "Courier" }
    if key.hasSuffix("Color") { return "#102030" }
    if key == "labelUppercase" || key == "labelHidden" { return true }
    if key.hasSuffix("FontWeight") { return 700.0 }
    return 7.0
  }

  // MARK: The theme

  func testNoThemeOrOneWithNoKeyIsTheSdksDefaultTheme() {
    XCTAssertEqual(PaymentCardFormTheme(bridged: nil), untouched)
    XCTAssertEqual(theme([:]), untouched)
  }

  func testTheThemeOfTheSdkHasTheKeysJsChecks() {
    XCTAssertEqual(Set(properties(of: untouched).keys), keys)
  }

  func testEachKeyJsSendsSetsTheSdksPropertyOfThatNameAndNoOther() {
    for key in keys {
      XCTAssertEqual(changed(in: theme([key: sample(key)])), [key], "what the key \(key) changed")
    }
  }

  func testEveryKeyAtOnceGivesTheThemeWrittenOut() {
    let sent = theme([
      "fontFamily": "Courier",
      "labelColor": "#112233",
      "labelFontSize": 13.0,
      "labelFontWeight": 600.0,
      "labelLineHeight": 18.0,
      "labelUppercase": true,
      "labelLetterSpacing": -0.5,
      "labelHidden": true,
      "inputTextColor": "#445566",
      "inputFontSize": 19.0,
      "inputFontWeight": 500.0,
      "inputHeight": 48.0,
      "placeholderColor": "#778899",
      "inputBorderColor": "#AABBCC",
      "inputBorderWidth": 2.0,
      "inputBackgroundColor": "#DDEEFF",
      "inputPaddingVertical": 10.0,
      "inputPaddingHorizontal": 14.0,
      "inputBorderRadius": 8.0,
      "inputErrorBorderColor": "#FF0000",
      "errorTextColor": "#EE0000",
      "errorFontSize": 11.0,
      "errorMinHeight": 16.0,
      "errorSpacing": 6.0,
      "groupSpacing": 20.0,
      "fieldSpacing": 5.0,
      "formPadding": 12.5,
      "formBackgroundColor": "#01020380",
    ])
    var expected = PaymentCardFormTheme()
    expected.fontFamily = "Courier"
    expected.labelColor = rgba(0x11, 0x22, 0x33)
    expected.labelFontSize = 13
    expected.labelFontWeight = 600
    expected.labelLineHeight = 18
    expected.labelUppercase = true
    expected.labelLetterSpacing = -0.5
    expected.labelHidden = true
    expected.inputTextColor = rgba(0x44, 0x55, 0x66)
    expected.inputFontSize = 19
    expected.inputFontWeight = 500
    expected.inputHeight = 48
    expected.placeholderColor = rgba(0x77, 0x88, 0x99)
    expected.inputBorderColor = rgba(0xAA, 0xBB, 0xCC)
    expected.inputBorderWidth = 2
    expected.inputBackgroundColor = rgba(0xDD, 0xEE, 0xFF)
    expected.inputPaddingVertical = 10
    expected.inputPaddingHorizontal = 14
    expected.inputBorderRadius = 8
    expected.inputErrorBorderColor = rgba(0xFF, 0x00, 0x00)
    expected.errorTextColor = rgba(0xEE, 0x00, 0x00)
    expected.errorFontSize = 11
    expected.errorMinHeight = 16
    expected.errorSpacing = 6
    expected.groupSpacing = 20
    expected.fieldSpacing = 5
    expected.formPadding = 12.5
    expected.formBackgroundColor = rgba(0x01, 0x02, 0x03, 0x80)
    XCTAssertEqual(sent, expected)
    // The written-out theme leaves no key of JS out.
    XCTAssertEqual(changed(in: sent), keys)
  }

  func testAKeyOfAnotherTypeOrNullKeepsTheDefaultAndFailsNothing() {
    for key in keys {
      let own = sample(key)
      let wrong: [Any] = [NSNull(), "7", 7.0, true, [7.0], ["value": 7.0], "#GGGGGG"].filter { value in
        // A value of the key's own kind is the one case that applies.
        if key == "fontFamily" { return !(value is String) }
        if own is String { return (value as? String) != "#102030" }
        if own is Bool { return !(value is Bool) }
        return !(value is Double)
      }
      for value in wrong {
        XCTAssertEqual(theme([key: value]), untouched, "\(key) = \(value)")
      }
    }
  }

  func testANumberIsNoFlagAndAFlagIsNoNumber() {
    // Both arrive as NSNumber, so the mapper tells them apart itself.
    XCTAssertEqual(theme(["labelHidden": 1]), untouched)
    XCTAssertEqual(theme(["labelHidden": 0]), untouched)
    XCTAssertEqual(theme(["labelHidden": NSNumber(value: 1)]), untouched)
    XCTAssertEqual(theme(["formPadding": true]), untouched)
    XCTAssertEqual(theme(["labelFontWeight": true]), untouched)
    XCTAssertEqual(theme(["formPadding": NSNumber(value: true)]), untouched)
    XCTAssertEqual(theme(["labelHidden": NSNumber(value: true)]).labelHidden, true)
    XCTAssertEqual(theme(["formPadding": NSNumber(value: 1)]).formPadding, 1)
  }

  func testAKeyTheThemeDoesNotHaveIsIgnored() {
    XCTAssertEqual(theme(["helperTextColor": "#102030", "helperFontSize": 7.0, "labelColour": "#102030"]), untouched)
  }

  func testAColorIsRrggbbOrRrggbbaaInEitherCaseTheAlphaLast() {
    XCTAssertEqual(theme(["labelColor": "#102030"]).labelColor, rgba(0x10, 0x20, 0x30))
    XCTAssertEqual(theme(["labelColor": "#abcdef"]).labelColor, rgba(0xAB, 0xCD, 0xEF))
    XCTAssertEqual(theme(["labelColor": "#ABCDEF"]).labelColor, rgba(0xAB, 0xCD, 0xEF))
    XCTAssertEqual(theme(["labelColor": "#10203040"]).labelColor, rgba(0x10, 0x20, 0x30, 0x40))
    XCTAssertEqual(theme(["labelColor": "#FFFFFF00"]).labelColor, rgba(0xFF, 0xFF, 0xFF, 0x00))
    XCTAssertEqual(theme(["labelColor": "#000000"]).labelColor, rgba(0, 0, 0))
    // An optional color of the SDK is set the same way.
    XCTAssertEqual(theme(["placeholderColor": "#10203040"]).placeholderColor, rgba(0x10, 0x20, 0x30, 0x40))
  }

  func testAColorHasTheComponentsItsDigitsName() {
    var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
    XCTAssertTrue(UIColor(theme(["labelColor": "#FF800040"]).labelColor).getRed(&red, green: &green, blue: &blue, alpha: &alpha))
    XCTAssertEqual(red, 1, accuracy: 0.002)
    XCTAssertEqual(green, 128.0 / 255, accuracy: 0.002)
    XCTAssertEqual(blue, 0, accuracy: 0.002)
    XCTAssertEqual(alpha, 64.0 / 255, accuracy: 0.002)
  }

  func testAColorInAnotherFormKeepsTheDefault() {
    let refused = [
      "", "#", "102030", "#123", "#1234", "#12345", "#1234567", "#123456789", "#12345G", "#+12345", "#-1234567",
      " #102030", "#102030 ", "red", "rgb(1,2,3)", "0x102030", "#１２３４５６",
    ]
    for text in refused {
      XCTAssertEqual(theme(["labelColor": text]), untouched, "labelColor = '\(text)'")
    }
  }

  func testALengthIsTakenFrom0ToTheLimitOfJsAndSkippedOutsideIt() throws {
    let limit = try XCTUnwrap(limits["length"])
    XCTAssertEqual(theme(["inputBorderWidth": 0.0]).inputBorderWidth, 0)
    XCTAssertEqual(theme(["inputBorderWidth": limit]).inputBorderWidth, limit)
    XCTAssertEqual(theme(["inputBorderWidth": 0.5]).inputBorderWidth, 0.5)
    for value in [-0.001, -1, limit + 0.001, 1e9, Double.nan, Double.infinity, -Double.infinity] {
      XCTAssertEqual(theme(["inputBorderWidth": value]), untouched, "inputBorderWidth = \(value)")
    }
    // A length the SDK has no default for stays unset.
    XCTAssertNil(theme(["inputHeight": limit + 1]).inputHeight)
    XCTAssertEqual(theme(["inputHeight": 0.0]).inputHeight, 0)
  }

  func testAFontSizeIsTakenAbove0UpToTheLimitOfJs() throws {
    let limit = try XCTUnwrap(limits["fontSize"])
    XCTAssertEqual(theme(["inputFontSize": limit]).inputFontSize, limit)
    XCTAssertEqual(theme(["inputFontSize": 0.5]).inputFontSize, 0.5)
    for value in [0, -1, limit + 0.001, Double.nan, Double.infinity] {
      XCTAssertEqual(theme(["inputFontSize": value]), untouched, "inputFontSize = \(value)")
    }
  }

  func testALineHeightIsTakenAbove0UpToItsOwnLimit() throws {
    let limit = try XCTUnwrap(limits["lineHeight"])
    XCTAssertGreaterThan(limit, try XCTUnwrap(limits["fontSize"]))
    XCTAssertEqual(theme(["labelLineHeight": limit]).labelLineHeight, limit)
    for value in [0, -1, limit + 0.001, Double.nan] {
      XCTAssertNil(theme(["labelLineHeight": value]).labelLineHeight, "labelLineHeight = \(value)")
    }
  }

  func testALetterSpacingIsTakenBetweenTheLimitsOfJsNegativeToo() throws {
    let limit = try XCTUnwrap(limits["letterSpacing"])
    XCTAssertEqual(theme(["labelLetterSpacing": limit]).labelLetterSpacing, limit)
    XCTAssertEqual(theme(["labelLetterSpacing": -limit]).labelLetterSpacing, -limit)
    XCTAssertEqual(theme(["labelLetterSpacing": 0.0]).labelLetterSpacing, 0)
    for value in [limit + 0.001, -limit - 0.001, Double.nan, -Double.infinity] {
      XCTAssertNil(theme(["labelLetterSpacing": value]).labelLetterSpacing, "labelLetterSpacing = \(value)")
    }
  }

  func testAWeightIsACssWeightFrom100To900() {
    XCTAssertEqual(theme(["labelFontWeight": 100.0]).labelFontWeight, 100)
    XCTAssertEqual(theme(["labelFontWeight": 900.0]).labelFontWeight, 900)
    XCTAssertEqual(theme(["inputFontWeight": 700.0]).inputFontWeight, 700)
    for value in [99, 900.5, 0, -400, Double.nan] {
      XCTAssertEqual(theme(["labelFontWeight": value]).labelFontWeight, untouched.labelFontWeight, "labelFontWeight = \(value)")
      XCTAssertNil(theme(["inputFontWeight": value]).inputFontWeight, "inputFontWeight = \(value)")
    }
  }

  func testANumberArrivesAsAnyNumberAndIsReadAsOne() {
    XCTAssertEqual(theme(["formPadding": 7]).formPadding, 7)
    XCTAssertEqual(theme(["formPadding": Float(7)]).formPadding, 7)
    XCTAssertEqual(theme(["formPadding": NSNumber(value: 7.5)]).formPadding, 7.5)
  }

  func testAFlagIsTakenAsTrueAndAsFalse() {
    XCTAssertEqual(theme(["labelHidden": true]).labelHidden, true)
    XCTAssertEqual(theme(["labelHidden": false]).labelHidden, false)
    XCTAssertEqual(theme(["labelUppercase": true]).labelUppercase, true)
  }

  func testTheFontFamilyIsTheNameAsItIs() {
    XCTAssertEqual(theme(["fontFamily": "Inter"]).fontFamily, "Inter")
    XCTAssertEqual(theme(["fontFamily": " Inter Display "]).fontFamily, " Inter Display ")
  }

  func testAKeyThatDoesNotFitLeavesTheKeysBesideItApplied() {
    var expected = PaymentCardFormTheme()
    expected.labelColor = rgba(0x10, 0x20, 0x30)
    expected.formPadding = 9
    XCTAssertEqual(theme(["labelColor": "#102030", "inputBorderWidth": -1.0, "labelHidden": "yes", "formPadding": 9.0]), expected)
  }

  // MARK: The strings

  private var strings: [String: Any] {
    Dictionary(uniqueKeysWithValues: JsSources.localeKeys.map { ($0, "text of \($0)") })
  }

  func testTheStringsOfTheSdkHaveTheKeysJsListsAndTheNoticeOfIos() throws {
    let sent = try XCTUnwrap(GopayLocaleStrings(bridged: strings))
    XCTAssertEqual(Set(properties(of: sent).keys), JsSources.localeKeys.union(["screenCaptureNotice"]))
  }

  func testACompleteSetGivesEachStringToTheSdksPropertyOfItsName() throws {
    let sent = try XCTUnwrap(GopayLocaleStrings(bridged: strings))
    for (name, value) in properties(of: sent) where name != "screenCaptureNotice" {
      XCTAssertEqual(value as? String, "text of \(name)")
    }
    XCTAssertEqual(sent.screenCaptureNotice, "", "left out, the notice is empty, as in the SDK")
  }

  func testASetWithAnyKeyMissingNullOrOfAnotherTypeIsNone() {
    for key in JsSources.localeKeys {
      var missing = strings
      missing[key] = nil
      XCTAssertNil(GopayLocaleStrings(bridged: missing), "without \(key)")
      var null = strings
      null[key] = NSNull()
      XCTAssertNil(GopayLocaleStrings(bridged: null), "\(key) null")
      var number = strings
      number[key] = 7.0
      XCTAssertNil(GopayLocaleStrings(bridged: number), "\(key) a number")
    }
    XCTAssertNil(GopayLocaleStrings(bridged: nil))
    XCTAssertNil(GopayLocaleStrings(bridged: [:]))
  }

  func testAnEmptyStringIsAStringAndTheNoticeIsTakenOnlyAsAString() throws {
    var empty = strings
    empty["pay"] = ""
    XCTAssertEqual(GopayLocaleStrings(bridged: empty)?.pay, "")

    var notice = strings
    notice["screenCaptureNotice"] = "Recording"
    XCTAssertEqual(GopayLocaleStrings(bridged: notice)?.screenCaptureNotice, "Recording")
    notice["screenCaptureNotice"] = 7
    XCTAssertEqual(GopayLocaleStrings(bridged: notice), GopayLocaleStrings(bridged: strings))
  }

  // MARK: The validation display

  func testValidationIsTheSdksDisplayOfThatNameHiddenForAnythingElse() {
    XCTAssertEqual(PaymentCardFormValidationDisplay(bridged: "hidden"), .hidden)
    XCTAssertEqual(PaymentCardFormValidationDisplay(bridged: "live"), .live)
    XCTAssertEqual(PaymentCardFormValidationDisplay(bridged: "onSubmit"), .onSubmit)
    for value in [nil, "", "LIVE", "onsubmit", "ON_SUBMIT", "always"] as [String?] {
      XCTAssertEqual(PaymentCardFormValidationDisplay(bridged: value), .hidden, value ?? "nil")
    }
  }
}
