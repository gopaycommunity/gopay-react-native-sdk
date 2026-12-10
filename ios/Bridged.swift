import Foundation
import GopaySDK

// What crosses the bridge as data, and the values of JS the SDK takes in its own types: the
// envelope, the SDK's error and models as JS sees them, and the small conversions of the module's
// arguments. Nothing here needs Expo, so the tests of the bridge (ios-tests/) compile this file and
// PaymentCardFormProps.swift against the SDK alone.

enum Envelope {
  static func success(_ result: Any?) -> [String: Any] {
    ["result": result ?? NSNull()]
  }

  static func failure(_ error: GopaySDKError) -> [String: Any] {
    ["error": error.bridged]
  }

  /// The result of `body`, or the `GopaySDKError` it throws as data. Any other error is rethrown.
  static func of(_ body: () async throws -> Any?) async rethrows -> [String: Any] {
    do {
      return success(try await body())
    } catch let error as GopaySDKError {
      return failure(error)
    }
  }
}

/// `values` without the entries that are nil, so that JS sees them as missing.
func compact(_ values: [String: Any?]) -> [String: Any] {
  values.compactMapValues { $0 }
}

extension GopaySDKError {
  /// Every field JS sees, as the envelope and the `onGopayError` event carry it.
  var bridged: [String: Any] {
    var bridged: [String: Any] = ["code": code.rawValue, "message": message]
    bridged["httpStatus"] = httpStatus
    bridged["chargeState"] = chargeState?.bridged
    if let gateway = gatewayError {
      bridged["gatewayError"] = compact([
        "error": gateway.error, "message": gateway.message, "detail": gateway.detail,
      ])
    }
    return bridged
  }
}

// MARK: - Models as JS sees them: the property names of the SDK, enums as their raw values.

extension PaymentDetails {
  /// Without `paymentSecret`: the bridge never sends a secret back to JS.
  var bridged: [String: Any] {
    compact([
      "id": id,
      "orderNumber": orderNumber,
      "state": state.rawValue,
      "amount": amount,
      "currency": currency.rawValue,
      "gatewayUrl": gatewayUrl,
      "customer": customer.bridged,
      "charge": charge?.bridged,
    ])
  }
}

extension PaymentCustomer {
  var bridged: [String: Any] {
    compact([
      "email": email,
      "firstName": firstName,
      "lastName": lastName,
      "phoneNumber": phoneNumber,
      "city": city,
      "street": street,
      "postalCode": postalCode,
      "countryCode": countryCode,
      "customerId": customerId,
    ])
  }
}

extension PaymentOutcome {
  var bridged: [String: Any] {
    compact([
      "outcome": outcome.rawValue,
      "payment": payment.bridged,
      "charge": charge?.bridged,
    ])
  }
}

extension ChargePaymentResponse {
  var bridged: [String: Any] {
    compact([
      "id": id,
      "state": state.rawValue,
      "paymentInstrument": paymentInstrument.map { instrument in
        compact([
          "paymentInstrument": instrument.paymentInstrument,
          "details": instrument.details.map { details in
            compact([
              "inputType": details.inputType,
              "maskedPan": details.maskedPan,
              "expirationMonth": details.expirationMonth,
              "expirationYear": details.expirationYear,
              "scheme": details.scheme?.rawValue,
              "fingerprint": details.fingerprint,
            ])
          },
        ])
      },
      "action": action.map { action in
        compact([
          "actionType": action.actionType.rawValue,
          "state": action.state?.rawValue,
          "redirectUrl": action.redirectUrl,
        ])
      },
      "failReason": failReason,
    ])
  }
}

extension EncryptedCardPayloadWithMetadata {
  var bridged: [String: Any] {
    compact([
      "encryptedPayload": encryptedPayload,
      "cardMetadata": cardMetadata?.bridged,
    ])
  }
}

extension CardMetadata {
  var bridged: [String: Any] {
    compact([
      "scheme": scheme.rawValue,
      "corporate": corporate,
      "brand": brand,
      "serviceType": serviceType?.rawValue,
      "issuer": issuer,
      "issuerCountry": issuerCountry,
    ])
  }
}

extension QrPaymentDetails {
  var bridged: [String: Any] {
    compact([
      "amount": amount,
      "currency": currency.rawValue,
      "recipient": compact([
        "name": recipient.name,
        "bankAccount": recipient.bankAccount.map { account in
          compact([
            "local": account.local.map { local in
              [
                "prefix": local.prefix,
                "accountNumber": local.accountNumber,
                "bankCode": local.bankCode,
                "variableSymbol": local.variableSymbol,
              ]
            },
            "international": account.international.map { international in
              compact([
                "bic": international.bic,
                "iban": international.iban,
                "reference": international.reference,
              ])
            },
          ])
        },
        "address": recipient.address.map { address in
          compact([
            "street": address.street,
            "city": address.city,
            "zipCode": address.zipCode,
            "country": address.country,
          ])
        },
      ]),
      "qrCode": compact([
        "spayd": qrCode.spayd,
        "paybysquare": qrCode.paybysquare,
        "sepa": qrCode.sepa,
        "mnbQr": qrCode.mnbQr,
      ]),
    ])
  }
}

// MARK: - Values of JS as the SDK takes them

/// The SDK's `ChallengePreference` for its API value, or nil for none.
func bridgedChallengePreference(_ value: String?) -> ChallengePreference? {
  value.flatMap(ChallengePreference.init(rawValue:))
}

/// `redirectUrl` as the SDK takes it. The Android SDK takes the string and refuses one that does
/// not start with `http://` or `https://`, in any letter case, with `PAYMENT_010`; the iOS SDK
/// takes a `URL` and refuses one whose scheme is neither. What only Android would refuse
/// (`https:host`), and a string that is no `URL` at all, goes to the SDK as a URL without a
/// scheme, which it refuses with that code and reports to `errorCallback` as the Android SDK
/// does. The bridge makes no error of its own here; the SDK's message then ends "no scheme at
/// all", for `https:host` too.
///
/// One case stays apart from Android: a string that starts with `http(s)://` and that
/// `URL(string:)` does not take (a space or a non-ASCII character on iOS 16) is refused here at
/// once, as an app on the iOS SDK alone could not pass it either, while the Android SDK hands
/// it to its WebView.
func challengeUrl(_ redirectUrl: String) -> URL {
  guard let url = URL(string: redirectUrl) else { return unloadableChallengeUrl }
  let lowercased = redirectUrl.lowercased()
  if lowercased.hasPrefix("http://") || lowercased.hasPrefix("https://") { return url }
  // The SDK refuses every other scheme itself, and says which it was.
  let scheme = url.scheme?.lowercased()
  return scheme == "http" || scheme == "https" ? unloadableChallengeUrl : url
}

/// A URL without a scheme, which the SDK refuses with `PAYMENT_010` before it opens anything.
private let unloadableChallengeUrl = URL(string: "redirectUrl")!

extension GopayEnvironment {
  /// `'production'`, or `'development'` with its base URL; anything else is the sandbox, never
  /// production. The JS layer sends one of the three.
  init(bridged environment: String, baseUrl: String?) {
    switch environment {
    case "production": self = .production
    case "development": self = .development(baseUrl: baseUrl ?? "")
    default: self = .sandbox
    }
  }
}

/// `GopayConfig.customLocales` as JS sends it, locale code to its strings: every complete set under
/// its code. JS sends only complete sets, and one that is not is skipped here.
func bridgedCustomLocales(_ values: [String: Any]?) -> [String: GopayLocaleStrings] {
  (values ?? [:]).compactMapValues { GopayLocaleStrings(bridged: $0 as? [String: Any]) }
}

extension ThreeDSMode {
  /// `'automatic'` (also for none) or `'manual'`. Throws `VALIDATION_007`, as the SDK does for a
  /// time that is not positive, for a value that is neither of the two: taken as automatic, it
  /// would open a challenge the app meant to run.
  init(bridged value: String?) throws {
    switch value {
    case nil, "automatic": self = .automatic
    case "manual": self = .manual
    default:
      throw GopaySDKError(
        .validationInvalidInput,
        message: "awaitChargeState needs threeDSMode 'automatic' or 'manual'"
      )
    }
  }
}
