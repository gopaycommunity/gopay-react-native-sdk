// swift-tools-version:5.9

import Foundation
import PackageDescription

// The tests of the bridge's iOS side. Not part of the npm package and not seen by the podspec: this
// package compiles the two Swift files of ../ios that need no Expo (through the link
// Sources/GopayBridge) against the native GoPay iOS SDK alone, the version the podspec links, and
// runs the XCTest cases of Tests/ on a simulator:
//
//   xcodebuild test -scheme GopayBridgeTests-Package -destination 'platform=iOS Simulator,name=<a simulator>'
//
// from this folder. No `pod install`, no React Native and no prebuilt example are needed.

/// `gopayNativeSdkVersion` of ../package.json, the one place the native SDK version is written.
let nativeSdkVersion: Version = {
  let packageJson = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../package.json")
  guard let data = try? Data(contentsOf: packageJson),
        let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let text = json["gopayNativeSdkVersion"] as? String,
        let version = Version(text)
  else { fatalError("gopayNativeSdkVersion not found in \(packageJson.path)") }
  return version
}()

let package = Package(
  name: "GopayBridgeTests",
  platforms: [.iOS("16.4")],
  dependencies: [
    .package(url: "https://github.com/gopaycommunity/gopay-ios-sdk", exact: nativeSdkVersion),
  ],
  targets: [
    .target(
      name: "GopayBridge",
      dependencies: [.product(name: "GopaySDK", package: "gopay-ios-sdk")],
      path: "Sources/GopayBridge",
      // The files of ../ios without ExpoModulesCore. A new one that is to be tested goes here.
      sources: ["Bridged.swift", "PaymentCardFormProps.swift"]
    ),
    .testTarget(
      name: "GopayBridgeTests",
      dependencies: ["GopayBridge", .product(name: "GopaySDK", package: "gopay-ios-sdk")],
      path: "Tests/GopayBridgeTests"
    ),
  ],
  swiftLanguageVersions: [.v5]
)
