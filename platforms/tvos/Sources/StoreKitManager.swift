import Foundation
import StoreKit

@MainActor
final class StoreKitManager: ObservableObject {
    static let monthlySKU = "cozy_pro_monthly"
    static let yearlySKU = "cozy_pro_yearly"
    static let lifetimeSKU = "cozy_pro_lifetime"
    static let allSKUs = [monthlySKU, yearlySKU, lifetimeSKU]

    @Published var products: [Product] = []
    @Published var isPro: Bool = false
    @Published var lastError: String?

    init() {
        Task {
            await loadProducts()
            await refreshEntitlements()
        }
    }

    func loadProducts() async {
        do {
            products = try await Product.products(for: Self.allSKUs)
        } catch {
            lastError = error.localizedDescription
        }
    }

    func purchase(skuId: String) async {
        guard let product = products.first(where: { $0.id == skuId }) else {
            lastError = "Product unavailable"
            return
        }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                if case .verified(let transaction) = verification {
                    await transaction.finish()
                    isPro = true
                }
            case .userCancelled, .pending:
                break
            @unknown default:
                break
            }
        } catch {
            lastError = error.localizedDescription
        }
    }

    func refreshEntitlements() async {
        var unlocked = false
        for await result in Transaction.currentEntitlements {
            if case .verified(let tx) = result, Self.allSKUs.contains(tx.productID) {
                unlocked = true
            }
        }
        isPro = unlocked
    }

    func restorePurchases() async {
        do {
            try await AppStore.sync()
            await refreshEntitlements()
        } catch {
            lastError = error.localizedDescription
        }
    }
}
