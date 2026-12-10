import GopaySDK
import XCTest

@testable import GopayBridge

/// The envelope, the error it carries and the values of JS the SDK takes in its own types.
final class BridgedErrorTests: XCTestCase {
  private struct NotTheSdks: Error, Equatable {}

  private let charge = ChargePaymentResponse(id: "charge-1", state: .failed, failReason: "DECLINED")

  /// Codes of the shared contract that only the Android SDK throws.
  private let androidOnly: Set<String> = ["CONFIG_004"]

  private var strings: [String: Any] {
    Dictionary(uniqueKeysWithValues: JsSources.localeKeys.map { ($0, "text of \($0)") })
  }

  // MARK: The envelope

  func testAResultCrossesAsResultNilAsNull() async {
    let text = await Envelope.of { "payment-1" }
    XCTAssertEqual(whole(text), ["result": "payment-1"])
    let none = await Envelope.of { nil }
    XCTAssertEqual(whole(none), ["result": NSNull()])
    XCTAssertEqual(whole(Envelope.success(false)), ["result": false])
    XCTAssertEqual(whole(Envelope.success(nil)), ["result": NSNull()])
  }

  func testAnSdkErrorCrossesAsErrorWithOnlyItsCodeAndMessageWhenItHasNoMore() async throws {
    let sent = try await Envelope.of { throw GopaySDKError(.authPaymentSessionClosed, message: "closed") }
    XCTAssertEqual(whole(sent), ["error": ["code": "AUTH_013", "message": "closed"]])
  }

  func testAnSdkErrorCrossesWithEveryFieldJsReads() {
    let error = GopaySDKError(
      .paymentDeclined,
      message: "declined",
      httpStatus: 402,
      underlying: NSError(domain: "underlying-that-stays-native", code: 7),
      gatewayError: GopayGatewayError(error: "declined", message: "Card declined", detail: "by issuer"),
      chargeState: charge
    )
    let sent = error.bridged
    XCTAssertEqual(whole(sent), [
      "code": "PAYMENT_006",
      "message": "declined",
      "httpStatus": 402,
      "chargeState": charge.bridged,
      "gatewayError": ["error": "declined", "message": "Card declined", "detail": "by issuer"],
    ])
    XCTAssertEqual(sent["httpStatus"] as? Int, 402)
    // The names are those of NativeError and GopayGatewayError in JS.
    XCTAssertEqual(Set(sent.keys), Set(JsSources.nativeError.keys))
    XCTAssertEqual(Set((sent["gatewayError"] as? [String: Any] ?? [:]).keys), Set(JsSources.gatewayError.keys))
    XCTAssertEqual(Set(JsSources.nativeError.filter { !$0.value }.keys), ["code", "message"])
    XCTAssertFalse(GopayBridgeTests.strings(in: sent).contains { $0.contains("stays-native") })
    XCTAssertEqual(whole(Envelope.failure(error)), ["error": sent])
  }

  func testAnHttpErrorWithoutAGatewayBodyHasItsStatusAndNoGatewayError() {
    let sent = GopaySDKError(.networkServerError, message: "server", httpStatus: 503).bridged
    XCTAssertEqual(whole(sent), ["code": "NETWORK_003", "message": "server", "httpStatus": 503])
  }

  func testAGatewayBodyWithOneFieldCrossesWithThatFieldOnly() {
    let sent = GopaySDKError(.networkClientError, message: "client", httpStatus: 400, gatewayError: GopayGatewayError(message: "Bad request")).bridged
    XCTAssertEqual((sent["gatewayError"] as? [String: Any]).map(whole), ["message": "Bad request"])
  }

  func testWhatIsNotAnSdkErrorIsThrownOnNotDressedUpAsOne() async {
    do {
      _ = try await Envelope.of { throw NotTheSdks() }
      XCTFail("the envelope swallowed the error")
    } catch {
      XCTAssertTrue(error is NotTheSdks)
    }
  }

  // One way only: a code the iOS SDK has and JS does not list passes here, since `GopaySDKError.Code`
  // cannot be enumerated. The Android test compares the two sets whole, and JS lets an unknown code through.
  func testEveryCodeJsListsIsACodeOfTheSdkAndCrossesAsItIs() async throws {
    let codes = JsSources.errorCodes
    XCTAssertFalse(codes.isEmpty)
    for text in codes.subtracting(androidOnly) {
      guard let code = GopaySDKError.Code(rawValue: text) else {
        XCTFail("\(text) of GOPAY_ERROR_CODES is no code of the iOS SDK")
        continue
      }
      let sent = try await Envelope.of { throw GopaySDKError(code, message: "message of \(text)") }
      XCTAssertEqual(whole(sent), ["error": ["code": text, "message": "message of \(text)"]])
    }
    // What only Android throws is in the JS list and no code here; a code that moved fails this.
    for text in androidOnly {
      XCTAssertTrue(codes.contains(text), "\(text) is no longer in GOPAY_ERROR_CODES")
      XCTAssertNil(GopaySDKError.Code(rawValue: text), "\(text) is a code of the iOS SDK now")
    }
  }

  // MARK: The challenge preference and the 3DS mode

  func testEachChallengePreferenceOfJsIsTheSdksOfThatValueAnythingElseNone() {
    for value in JsSources.union("ChallengePreference") {
      XCTAssertEqual(bridgedChallengePreference(value)?.rawValue, value)
    }
    XCTAssertNil(bridgedChallengePreference(nil))
    XCTAssertNil(bridgedChallengePreference(""))
    XCTAssertNil(bridgedChallengePreference("auto"))
    XCTAssertNil(bridgedChallengePreference("NOT_ONE"))
  }

  func testEach3dsModeOfJsIsTheSdksAndAnotherOneIsValidation007InsteadOfAutomatic() async throws {
    XCTAssertEqual(JsSources.union("ThreeDSMode"), ["automatic", "manual"])
    XCTAssertEqual(try ThreeDSMode(bridged: nil), .automatic)
    XCTAssertEqual(try ThreeDSMode(bridged: "automatic"), .automatic)
    XCTAssertEqual(try ThreeDSMode(bridged: "manual"), .manual)
    for mode in ["", "MANUAL", "Automatic", "none"] {
      XCTAssertThrowsError(try ThreeDSMode(bridged: mode), mode) { error in
        XCTAssertEqual((error as? GopaySDKError)?.code, .validationInvalidInput)
      }
      let sent = try await Envelope.of { try ThreeDSMode(bridged: mode) }
      XCTAssertEqual((sent["error"] as? [String: Any])?["code"] as? String, "VALIDATION_007")
    }
  }

  // MARK: The redirect URL of a 3DS challenge

  private func isWeb(_ url: URL) -> Bool {
    let scheme = url.scheme?.lowercased()
    return scheme == "http" || scheme == "https"
  }

  func testARedirectUrlThatStartsAsAndroidAcceptsItGoesToTheSdkAsItIs() {
    for text in ["https://gw.example/3ds?id=1", "http://gw.example/3ds", "HTTPS://GW.example/3ds", "Http://gw.example"] {
      XCTAssertEqual(challengeUrl(text), URL(string: text), text)
      XCTAssertTrue(isWeb(challengeUrl(text)), text)
    }
  }

  func testWhatOnlyIosWouldAcceptGoesToTheSdkAsAUrlItRefuses() {
    // A scheme of the web without the two slashes: Android refuses the string by its start.
    for text in ["https:gw.example/3ds", "http:gw.example", "HTTPS:/gw.example", "https:"] {
      let url = challengeUrl(text)
      XCTAssertNil(url.scheme, "\(text) keeps no scheme, so the SDK answers PAYMENT_010")
      XCTAssertNotEqual(url, URL(string: text), text)
    }
  }

  func testAnotherSchemeOrNoneGoesToTheSdkWhichRefusesItItself() {
    for text in ["myapp://3ds", "ftp://gw.example/3ds", "javascript:alert(1)", "gw.example/3ds", "/3ds", "//gw.example/3ds"] {
      let url = challengeUrl(text)
      XCTAssertEqual(url, URL(string: text), text)
      XCTAssertFalse(isWeb(url), text)
    }
  }

  func testAStringThatIsNoUrlGoesToTheSdkAsAUrlWithoutAScheme() {
    let url = challengeUrl("")
    XCTAssertNil(URL(string: ""))
    XCTAssertNil(url.scheme)
  }

  func testNoStringBecomesAWebUrlUnlessItStartsAsOne() {
    let texts = [
      "", " ", "https", "https:", "https:/", "https:\\\\gw.example", " https://gw.example", "ht tps://gw.example",
      "https://gw.example/a b", "https://gw.exa mple", "https://přiklad.example/3ds", "about:blank", "data:text/html,x",
      "intent://gw.example#Intent;scheme=https;end", "redirectUrl",
    ]
    for text in texts {
      let url = challengeUrl(text)
      let lowercased = text.lowercased()
      if lowercased.hasPrefix("http://") || lowercased.hasPrefix("https://"), let parsed = URL(string: text) {
        XCTAssertEqual(url, parsed, "'\(text)' starts as a web address and is one")
      } else {
        XCTAssertFalse(isWeb(url), "'\(text)' must not reach the SDK as a web address, it got \(url)")
      }
    }
  }

  // MARK: The environment and the custom locales

  func testAnEnvironmentIsProductionOrDevelopmentByItsNameAndTheSandboxOtherwise() {
    XCTAssertEqual(GopayEnvironment(bridged: "production", baseUrl: nil), .production)
    XCTAssertEqual(GopayEnvironment(bridged: "sandbox", baseUrl: nil), .sandbox)
    XCTAssertEqual(
      GopayEnvironment(bridged: "development", baseUrl: "https://gw.dev.example/api/"),
      .development(baseUrl: "https://gw.dev.example/api/")
    )
    XCTAssertEqual(GopayEnvironment(bridged: "development", baseUrl: nil), .development(baseUrl: ""))
    // A base URL beside another environment is not used.
    XCTAssertEqual(GopayEnvironment(bridged: "production", baseUrl: "https://gw.dev.example/"), .production)
    for name in ["", "Production", "PRODUCTION", "prod", "live"] {
      XCTAssertEqual(GopayEnvironment(bridged: name, baseUrl: nil), .sandbox, "'\(name)' is the sandbox, never production")
    }
  }

  func testCustomLocalesKeepEachCompleteSetUnderItsCodeAndSkipTheOthers() {
    var missing = strings
    missing["pay"] = nil
    var wrongType = strings
    wrongType["pay"] = 7
    var withNotice = strings
    withNotice["screenCaptureNotice"] = "Recording"
    let sent = bridgedCustomLocales([
      "sk": strings,
      "hu-HU": withNotice,
      "missing": missing,
      "wrongType": wrongType,
      "notADictionary": "strings",
      "null": NSNull(),
    ])
    XCTAssertEqual(Set(sent.keys), ["sk", "hu-HU"])
    XCTAssertEqual(sent["sk"], GopayLocaleStrings(bridged: strings))
    XCTAssertEqual(sent["hu-HU"]?.screenCaptureNotice, "Recording")
    XCTAssertTrue(bridgedCustomLocales(nil).isEmpty)
    XCTAssertTrue(bridgedCustomLocales([:]).isEmpty)
  }
}
