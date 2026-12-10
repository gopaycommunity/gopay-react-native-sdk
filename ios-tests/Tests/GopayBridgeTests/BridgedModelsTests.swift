import GopaySDK
import XCTest

@testable import GopayBridge

/// The models of `Bridged.swift` as JS gets them.
final class BridgedModelsTests: XCTestCase {
  private let secret = "payment-secret-that-must-stay-native"

  private let fullCharge = ChargePaymentResponse(
    id: "charge-1",
    state: .actionRequired,
    paymentInstrument: PaymentInstrumentData(
      paymentInstrument: "PAYMENT_CARD",
      details: InstrumentDetails(
        inputType: "ENCRYPTED_CARD",
        maskedPan: "544300******0005",
        expirationMonth: "12",
        expirationYear: "2031",
        scheme: .mastercard,
        fingerprint: "fp-1"
      )
    ),
    action: ChargeAction(actionType: .emv3ds, state: .challengeRequired, redirectUrl: "https://gw.example/3ds"),
    failReason: "DECLINED_BY_ISSUER"
  )

  private let fullCustomer = PaymentCustomer(
    email: "jan@example.com",
    firstName: "Jan",
    lastName: "Novak",
    phoneNumber: "+420123456789",
    city: "Praha",
    street: "Dlouha 1",
    postalCode: "11000",
    countryCode: "CZE",
    customerId: "customer-1"
  )

  private var fullPayment: PaymentDetails {
    PaymentDetails(
      id: "payment-1",
      orderNumber: "order-1",
      state: .paymentMethodChosen,
      amount: 123_456,
      currency: .czk,
      gatewayUrl: "https://gw.example/pay",
      customer: fullCustomer,
      paymentSecret: secret,
      charge: fullCharge
    )
  }

  private let barePayment = PaymentDetails(
    id: "payment-2",
    orderNumber: "order-2",
    state: .created,
    amount: 100,
    currency: .eur,
    gatewayUrl: "https://gw.example/pay2",
    customer: PaymentCustomer(email: "eva@example.com")
  )

  private let fullQr = QrPaymentDetails(
    amount: 250_000,
    currency: .czk,
    recipient: QrRecipient(
      name: "GoPay",
      bankAccount: QrRecipientBankAccount(
        local: QrLocalBankAccount(prefix: "19", accountNumber: "2000145399", bankCode: "0800", variableSymbol: "42"),
        international: QrInternationalBankAccount(bic: "GIBACZPX", iban: "CZ6508000000192000145399", reference: "ref-1")
      ),
      address: QrRecipientAddress(street: "Planska 3", city: "Ceske Budejovice", zipCode: "37001", country: "CZE")
    ),
    qrCode: QrCodeList(spayd: "spayd-data", paybysquare: "pbs-data", sepa: "sepa-data", mnbQr: "mnb-data")
  )

  func testCompactLeavesOutNilAndKeepsFalseZeroAndTheEmptyString() {
    let sent = compact(["flag": false, "missing": nil, "count": 0, "text": ""])
    XCTAssertEqual(whole(sent), ["flag": false, "count": 0, "text": ""])
    XCTAssertTrue(compact(["missing": nil]).isEmpty)
  }

  func testAChargeWithEverythingCrossesUnderTheSdksNames() {
    assertMirrors(fullCharge, fullCharge.bridged)
  }

  func testAChargeIsTheDictionaryJsReadsWrittenOut() {
    XCTAssertEqual(whole(fullCharge.bridged), [
      "id": "charge-1",
      "state": "ACTION_REQUIRED",
      "paymentInstrument": [
        "paymentInstrument": "PAYMENT_CARD",
        "details": [
          "inputType": "ENCRYPTED_CARD",
          "maskedPan": "544300******0005",
          "expirationMonth": "12",
          "expirationYear": "2031",
          "scheme": "MASTERCARD",
          "fingerprint": "fp-1",
        ],
      ],
      "action": [
        "actionType": "EMV3DS",
        "state": "CHALLENGE_REQUIRED",
        "redirectUrl": "https://gw.example/3ds",
      ],
      "failReason": "DECLINED_BY_ISSUER",
    ])
  }

  func testAChargeWithNothingOptionalHasOnlyItsIdAndState() {
    let charge = ChargePaymentResponse(id: "charge-2", state: .requested)
    XCTAssertEqual(whole(charge.bridged), ["id": "charge-2", "state": "REQUESTED"])
    assertMirrors(charge, charge.bridged)
  }

  func testTheNestedPartsOfAChargeLeaveOutWhatTheyHaveNot() {
    let charge = ChargePaymentResponse(
      id: "charge-3",
      state: .processing,
      paymentInstrument: PaymentInstrumentData(paymentInstrument: "PAYMENT_CARD"),
      action: ChargeAction(actionType: .unknown)
    )
    XCTAssertEqual(whole(charge.bridged), [
      "id": "charge-3",
      "state": "PROCESSING",
      "paymentInstrument": ["paymentInstrument": "PAYMENT_CARD"],
      "action": ["actionType": "UNKNOWN"],
    ])
    assertMirrors(charge, charge.bridged)

    let details = ChargePaymentResponse(
      id: "charge-4",
      state: .processing,
      paymentInstrument: PaymentInstrumentData(paymentInstrument: "PAYMENT_CARD", details: InstrumentDetails(inputType: "CARD_TOKEN"))
    )
    assertMirrors(details, details.bridged)
  }

  func testACustomerCrossesUnderTheSdksNamesWithoutWhatIsNil() {
    assertMirrors(fullCustomer, fullCustomer.bridged)
    let bare = PaymentCustomer(email: "eva@example.com")
    XCTAssertEqual(whole(bare.bridged), ["email": "eva@example.com"])
    assertMirrors(bare, bare.bridged)
  }

  func testPaymentDetailsCrossUnderTheSdksNames() {
    let sent = fullPayment.bridged
    assertMirrors(fullPayment, sent)
    XCTAssertEqual(sent["amount"] as? Int, 123_456)
    XCTAssertEqual(sent["state"] as? String, "PAYMENT_METHOD_CHOSEN")
    XCTAssertEqual(sent["currency"] as? String, "CZK")
    XCTAssertEqual(sent["gatewayUrl"] as? String, "https://gw.example/pay")
  }

  func testPaymentDetailsWithoutAChargeHaveNoChargeEntry() {
    let sent = barePayment.bridged
    assertMirrors(barePayment, sent)
    XCTAssertEqual(Set(sent.keys), ["id", "orderNumber", "state", "amount", "currency", "gatewayUrl", "customer"])
  }

  func testThePaymentSecretNeverCrossesUnderAnyNameOrAsAnyValue() {
    let outcome = PaymentOutcome(outcome: .paid, payment: fullPayment)
    XCTAssertEqual(fullPayment.paymentSecret, secret)
    for sent in [fullPayment.bridged, outcome.bridged] {
      let all = strings(in: sent)
      XCTAssertFalse(all.contains { $0.contains(secret) }, "the secret's value crossed")
      XCTAssertFalse(all.contains { $0.lowercased().contains("secret") }, "a key names the secret")
    }
    XCTAssertNil(fullPayment.bridged["paymentSecret"])
    XCTAssertNil((outcome.bridged["payment"] as? [String: Any])?["paymentSecret"])
  }

  func testAPaymentOutcomeCarriesTheOutcomesRawValueThePaymentAndItsCharge() {
    let outcome = PaymentOutcome(outcome: .declined, payment: fullPayment)
    let sent = outcome.bridged
    assertMirrors(outcome, sent)
    XCTAssertEqual(sent["outcome"] as? String, "DECLINED")
    XCTAssertEqual((sent["payment"] as? [String: Any]).map(whole), whole(fullPayment.bridged))
    XCTAssertEqual((sent["charge"] as? [String: Any]).map(whole), whole(fullCharge.bridged))
  }

  func testAPaymentOutcomeWithoutAChargeHasNoChargeEntry() {
    let outcome = PaymentOutcome(outcome: .notCharged, payment: barePayment)
    let sent = outcome.bridged
    assertMirrors(outcome, sent)
    XCTAssertEqual(Set(sent.keys), ["outcome", "payment"])
  }

  func testQrPaymentDetailsCrossUnderTheSdksNames() {
    let sent = fullQr.bridged
    assertMirrors(fullQr, sent)
    XCTAssertEqual(sent["amount"] as? Int, 250_000)
  }

  func testQrPaymentDetailsWithNothingOptionalKeepTheRecipientAndQrCodeAsEmptyDictionaries() {
    let bare = QrPaymentDetails(amount: 1, currency: .unknown, recipient: QrRecipient(), qrCode: QrCodeList())
    XCTAssertEqual(whole(bare.bridged), [
      "amount": 1,
      "currency": "UNKNOWN",
      "recipient": [String: Any](),
      "qrCode": [String: Any](),
    ])
    assertMirrors(bare, bare.bridged)

    let emptyParts = QrPaymentDetails(
      amount: 1,
      currency: .czk,
      recipient: QrRecipient(bankAccount: QrRecipientBankAccount(), address: QrRecipientAddress()),
      qrCode: QrCodeList()
    )
    assertMirrors(emptyParts, emptyParts.bridged)
    let oneAccount = QrPaymentDetails(
      amount: 1,
      currency: .czk,
      recipient: QrRecipient(bankAccount: QrRecipientBankAccount(international: QrInternationalBankAccount())),
      qrCode: QrCodeList()
    )
    assertMirrors(oneAccount, oneAccount.bridged)
  }

  func testCardMetadataCrossUnderTheSdksNamesFalseAsFalse() {
    let full = CardMetadata(
      scheme: .visa,
      corporate: true,
      brand: "Visa Classic",
      serviceType: .debit,
      issuer: "Bank",
      issuerCountry: "CZE"
    )
    assertMirrors(full, full.bridged)

    let bare = CardMetadata(scheme: .unknown, corporate: false)
    XCTAssertEqual(whole(bare.bridged), ["scheme": "UNKNOWN", "corporate": false])
    XCTAssertEqual(bare.bridged["corporate"] as? Bool, false)
    assertMirrors(bare, bare.bridged)
  }

  // The SDK's mirror of the payload hides the JWE, so its two entries are read here one by one.
  func testAnEncryptedPayloadCrossesWithItsMetadataOrWithoutTheEntry() {
    let jwe = "header.key.iv.ciphertext.tag"
    let metadata = CardMetadata(scheme: .visa, corporate: false, serviceType: .credit)
    let with = EncryptedCardPayloadWithMetadata(encryptedPayload: jwe, cardMetadata: metadata)
    XCTAssertEqual(whole(with.bridged), ["encryptedPayload": jwe, "cardMetadata": metadata.bridged])
    XCTAssertEqual(Set(with.bridged.keys), Set(JsSources.model("EncryptedCardPayloadWithMetadata").keys))
    XCTAssertEqual(Set(properties(of: with).keys), Set(with.bridged.keys))

    let without = EncryptedCardPayloadWithMetadata(encryptedPayload: jwe, cardMetadata: nil)
    XCTAssertEqual(whole(without.bridged), ["encryptedPayload": jwe])
    XCTAssertEqual(JsSources.model("EncryptedCardPayloadWithMetadata")["cardMetadata"], true)
  }

  func testEveryValueJsDeclaresForAnEnumIsACaseOfTheSdk() {
    func cases<E: RawRepresentable>(_ type: E.Type, _ name: String, file: StaticString = #filePath, line: UInt = #line) where E.RawValue == String {
      for value in JsSources.union(name) {
        XCTAssertEqual(E(rawValue: value)?.rawValue, value, "\(name) '\(value)' of src/models.ts", file: file, line: line)
      }
    }
    cases(Currency.self, "Currency")
    cases(PaymentState.self, "PaymentState")
    cases(ChargeState.self, "ChargeState")
    cases(CardScheme.self, "CardScheme")
    cases(ChargeActionType.self, "ChargeActionType")
    cases(Emv3dsState.self, "Emv3dsState")
    cases(PaymentOutcome.Outcome.self, "PaymentOutcomeValue")
    cases(CardServiceType.self, "CardServiceType")
    cases(ChallengePreference.self, "ChallengePreference")
    cases(QrCodeFormat.self, "QrCodeFormat")
  }
}
