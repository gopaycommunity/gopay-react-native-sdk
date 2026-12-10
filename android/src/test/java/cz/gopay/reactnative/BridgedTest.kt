package cz.gopay.reactnative

import cz.gopay.sdk.model.CardMetadata
import cz.gopay.sdk.model.CardScheme
import cz.gopay.sdk.model.CardServiceType
import cz.gopay.sdk.model.ChargeAction
import cz.gopay.sdk.model.ChargeActionType
import cz.gopay.sdk.model.ChargePaymentResponse
import cz.gopay.sdk.model.ChargeState
import cz.gopay.sdk.model.Currency
import cz.gopay.sdk.model.Emv3dsState
import cz.gopay.sdk.model.EncryptedCardPayloadWithMetadata
import cz.gopay.sdk.model.InstrumentDetails
import cz.gopay.sdk.model.PaymentCustomer
import cz.gopay.sdk.model.PaymentDetails
import cz.gopay.sdk.model.PaymentInstrumentData
import cz.gopay.sdk.model.PaymentOutcome
import cz.gopay.sdk.model.PaymentState
import cz.gopay.sdk.model.QrCodeList
import cz.gopay.sdk.model.QrInternationalBankAccount
import cz.gopay.sdk.model.QrLocalBankAccount
import cz.gopay.sdk.model.QrPaymentDetails
import cz.gopay.sdk.model.QrRecipient
import cz.gopay.sdk.model.QrRecipientAddress
import cz.gopay.sdk.model.QrRecipientBankAccount
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The models of `Bridged.kt` as JS gets them. */
class BridgedTest {
  private val secret = "payment-secret-that-must-stay-native"

  private val fullCharge = ChargePaymentResponse(
    id = "charge-1",
    state = ChargeState.ACTION_REQUIRED,
    paymentInstrument = PaymentInstrumentData(
      paymentInstrument = "PAYMENT_CARD",
      details = InstrumentDetails(
        inputType = "ENCRYPTED_CARD",
        maskedPan = "544300******0005",
        expirationMonth = "12",
        expirationYear = "2031",
        scheme = CardScheme.MASTERCARD,
        fingerprint = "fp-1"
      )
    ),
    action = ChargeAction(
      actionType = ChargeActionType.EMV3DS,
      state = Emv3dsState.CHALLENGE_REQUIRED,
      redirectUrl = "https://gw.example/3ds"
    ),
    failReason = "DECLINED_BY_ISSUER"
  )

  private val fullCustomer = PaymentCustomer(
    email = "jan@example.com",
    firstName = "Jan",
    lastName = "Novak",
    phoneNumber = "+420123456789",
    city = "Praha",
    street = "Dlouha 1",
    postalCode = "11000",
    countryCode = "CZE",
    customerId = "customer-1"
  )

  private val fullPayment = PaymentDetails(
    id = "payment-1",
    orderNumber = "order-1",
    state = PaymentState.PAYMENT_METHOD_CHOSEN,
    amount = 123_456L,
    currency = Currency.CZK,
    customer = fullCustomer,
    gatewayUrl = "https://gw.example/pay",
    charge = fullCharge,
    paymentSecret = secret
  )

  private val barePayment = PaymentDetails(
    id = "payment-2",
    orderNumber = "order-2",
    state = PaymentState.CREATED,
    amount = 100L,
    currency = Currency.EUR,
    customer = PaymentCustomer(email = "eva@example.com"),
    gatewayUrl = "https://gw.example/pay2"
  )

  private val fullQr = QrPaymentDetails(
    amount = 250_000L,
    currency = Currency.CZK,
    recipient = QrRecipient(
      name = "GoPay",
      bankAccount = QrRecipientBankAccount(
        local = QrLocalBankAccount(prefix = "19", accountNumber = "2000145399", bankCode = "0800", variableSymbol = "42"),
        international = QrInternationalBankAccount(bic = "GIBACZPX", iban = "CZ6508000000192000145399", reference = "ref-1")
      ),
      address = QrRecipientAddress(street = "Planska 3", city = "Ceske Budejovice", zipCode = "37001", country = "CZE")
    ),
    qrCode = QrCodeList(spayd = "spayd-data", paybysquare = "pbs-data", sepa = "sepa-data", mnbQr = "mnb-data")
  )

  @Test
  fun `compact leaves out the entries that are null and keeps false, zero and the empty string`() {
    assertEquals(
      mapOf("flag" to false, "count" to 0, "text" to ""),
      compact("flag" to false, "missing" to null, "count" to 0, "text" to "")
    )
    assertEquals(emptyMap<String, Any>(), compact("missing" to null))
  }

  @Test
  fun `a charge with everything crosses under the SDK's names`() {
    assertMirrors(fullCharge, fullCharge.bridged())
  }

  @Test
  fun `a charge is the map JS reads, written out`() {
    assertEquals(
      mapOf(
        "id" to "charge-1",
        "state" to "ACTION_REQUIRED",
        "paymentInstrument" to mapOf(
          "paymentInstrument" to "PAYMENT_CARD",
          "details" to mapOf(
            "inputType" to "ENCRYPTED_CARD",
            "maskedPan" to "544300******0005",
            "expirationMonth" to "12",
            "expirationYear" to "2031",
            "scheme" to "MASTERCARD",
            "fingerprint" to "fp-1"
          )
        ),
        "action" to mapOf(
          "actionType" to "EMV3DS",
          "state" to "CHALLENGE_REQUIRED",
          "redirectUrl" to "https://gw.example/3ds"
        ),
        "failReason" to "DECLINED_BY_ISSUER"
      ),
      fullCharge.bridged()
    )
  }

  @Test
  fun `a charge with nothing optional has only its id and state`() {
    val charge = ChargePaymentResponse(id = "charge-2", state = ChargeState.REQUESTED)
    assertEquals(mapOf("id" to "charge-2", "state" to "REQUESTED"), charge.bridged())
    assertMirrors(charge, charge.bridged())
  }

  @Test
  fun `the nested parts of a charge leave out what they have not`() {
    val charge = ChargePaymentResponse(
      id = "charge-3",
      state = ChargeState.PROCESSING,
      paymentInstrument = PaymentInstrumentData(paymentInstrument = "PAYMENT_CARD"),
      action = ChargeAction(actionType = ChargeActionType.UNKNOWN)
    )
    assertEquals(
      mapOf(
        "id" to "charge-3",
        "state" to "PROCESSING",
        "paymentInstrument" to mapOf("paymentInstrument" to "PAYMENT_CARD"),
        "action" to mapOf("actionType" to "UNKNOWN")
      ),
      charge.bridged()
    )
    assertMirrors(charge, charge.bridged())

    val details = charge.copy(
      paymentInstrument = PaymentInstrumentData("PAYMENT_CARD", InstrumentDetails(inputType = "CARD_TOKEN"))
    )
    assertMirrors(details, details.bridged())
  }

  @Test
  fun `a customer crosses under the SDK's names, without what is null`() {
    assertMirrors(fullCustomer, fullCustomer.bridged())
    val bare = PaymentCustomer(email = "eva@example.com")
    assertEquals(mapOf("email" to "eva@example.com"), bare.bridged())
    assertMirrors(bare, bare.bridged())
  }

  @Test
  fun `payment details cross under the SDK's names, the amount as a Double`() {
    val sent = fullPayment.bridged()
    assertMirrors(fullPayment, sent)
    assertEquals(123_456.0, sent["amount"])
    assertTrue(sent["amount"] is Double)
    assertEquals("PAYMENT_METHOD_CHOSEN", sent["state"])
    assertEquals("CZK", sent["currency"])
    assertEquals("https://gw.example/pay", sent["gatewayUrl"])
  }

  @Test
  fun `payment details without a charge have no charge entry`() {
    val sent = barePayment.bridged()
    assertMirrors(barePayment, sent)
    assertFalse(sent.containsKey("charge"))
    assertEquals(setOf("id", "orderNumber", "state", "amount", "currency", "gatewayUrl", "customer"), sent.keys)
  }

  @Test
  fun `the payment secret never crosses, under any name or as any value`() {
    val outcome = PaymentOutcome(PaymentOutcome.Outcome.PAID, fullPayment)
    for (sent in listOf(fullPayment.bridged(), outcome.bridged())) {
      val strings = stringsIn(sent)
      assertFalse("the secret's value crossed", strings.any { it.contains(secret) })
      assertFalse("a key names the secret", strings.any { it.contains("secret", ignoreCase = true) })
    }
    assertFalse(fullPayment.bridged().containsKey("paymentSecret"))
    @Suppress("UNCHECKED_CAST")
    assertFalse((outcome.bridged()["payment"] as Map<String, Any?>).containsKey("paymentSecret"))
  }

  @Test
  fun `a payment outcome carries the outcome's name, the payment and its charge`() {
    val outcome = PaymentOutcome(PaymentOutcome.Outcome.DECLINED, fullPayment)
    val sent = outcome.bridged()
    assertMirrors(outcome, sent)
    assertEquals("DECLINED", sent["outcome"])
    assertEquals(fullPayment.bridged(), sent["payment"])
    assertEquals(fullCharge.bridged(), sent["charge"])
  }

  @Test
  fun `a payment outcome without a charge has no charge entry`() {
    val outcome = PaymentOutcome(PaymentOutcome.Outcome.NOT_CHARGED, barePayment)
    val sent = outcome.bridged()
    assertMirrors(outcome, sent)
    assertEquals(setOf("outcome", "payment"), sent.keys)
  }

  @Test
  fun `QR payment details cross under the SDK's names, the amount as a Double`() {
    val sent = fullQr.bridged()
    assertMirrors(fullQr, sent)
    assertEquals(250_000.0, sent["amount"])
    assertTrue(sent["amount"] is Double)
  }

  @Test
  fun `QR payment details with nothing optional keep the recipient and qrCode as empty maps`() {
    val qr = QrPaymentDetails(amount = 1L, currency = Currency.UNKNOWN, recipient = QrRecipient(), qrCode = QrCodeList())
    val sent = qr.bridged()
    assertEquals(
      mapOf(
        "amount" to 1.0,
        "currency" to "UNKNOWN",
        "recipient" to emptyMap<String, Any>(),
        "qrCode" to emptyMap<String, Any>()
      ),
      sent
    )
    assertMirrors(qr, sent)

    val emptyParts = qr.copy(
      recipient = QrRecipient(bankAccount = QrRecipientBankAccount(), address = QrRecipientAddress())
    )
    assertMirrors(emptyParts, emptyParts.bridged())
    val oneAccount = qr.copy(
      recipient = QrRecipient(bankAccount = QrRecipientBankAccount(international = QrInternationalBankAccount()))
    )
    assertMirrors(oneAccount, oneAccount.bridged())
  }

  @Test
  fun `card metadata cross under the SDK's names, false as false`() {
    val full = CardMetadata(
      scheme = CardScheme.VISA,
      corporate = true,
      brand = "Visa Classic",
      serviceType = CardServiceType.DEBIT,
      issuer = "Bank",
      issuerCountry = "CZE"
    )
    assertMirrors(full, full.bridged())

    val bare = CardMetadata(scheme = CardScheme.UNKNOWN, corporate = false)
    assertEquals(mapOf("scheme" to "UNKNOWN", "corporate" to false), bare.bridged())
    assertMirrors(bare, bare.bridged())
  }

  @Test
  fun `an encrypted payload crosses with its metadata, or without the entry when there is none`() {
    val metadata = CardMetadata(scheme = CardScheme.VISA, corporate = false, serviceType = CardServiceType.CREDIT)
    val with = EncryptedCardPayloadWithMetadata("header.key.iv.ciphertext.tag", metadata)
    assertMirrors(with, with.bridged())
    assertEquals(metadata.bridged(), with.bridged()["cardMetadata"])

    val without = EncryptedCardPayloadWithMetadata("header.key.iv.ciphertext.tag", null)
    assertEquals(mapOf("encryptedPayload" to "header.key.iv.ciphertext.tag"), without.bridged())
    assertMirrors(without, without.bridged())
  }

  @Test
  fun `every enum of the models has the values JS declares, so its name is a value JS knows`() {
    val enums: Map<String, Array<out Enum<*>>> = mapOf(
      "Currency" to Currency.values(),
      "PaymentState" to PaymentState.values(),
      "ChargeState" to ChargeState.values(),
      "CardScheme" to CardScheme.values(),
      "ChargeActionType" to ChargeActionType.values(),
      "Emv3dsState" to Emv3dsState.values(),
      "PaymentOutcomeValue" to PaymentOutcome.Outcome.values(),
      "CardServiceType" to CardServiceType.values()
    )
    for ((name, values) in enums) {
      assertEquals("$name in the SDK and in src/models.ts", JsSources.union(name), values.map { it.name }.toSet())
    }
  }
}
