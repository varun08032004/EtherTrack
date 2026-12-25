// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IStructuredProduct {
    // Product management
    function createProduct(
        string memory name,
        string memory description,
        uint8 productType,
        address[] memory underlyingAssets,
        uint256[] memory assetIds,
        uint256[] memory weights,
        address quoteAsset,
        uint256 maturity,
        uint256 capitalProtection,
        uint256 participationRate,
        uint256 couponRate,
        uint256 barrierLevel,
        uint8 barrierType,
        uint256 autocallTrigger,
        uint256 autocallFrequency,
        bool earlyRedemptionEnabled,
        uint256 managementFeeBps,
        uint256 performanceFeeBps,
        uint256 minInvestment,
        uint256 maxInvestment,
        uint256 subscriptionStart,
        uint256 subscriptionEnd,
        address feeRecipient
    ) external returns (uint256);

    function openProduct(uint256 productId) external;
    function closeProduct(uint256 productId) external;

    // Subscription
    function subscribe(uint256 productId, uint256 amount) external returns (uint256);
    function redeem(uint256 subscriptionId) external;

    // NAV
    function updateNAV(uint256 productId) external;
    function getCurrentNAV(uint256 productId) external view returns (uint256);

    // Price updates
    function updateUnderlyingPrice(address asset, uint256 assetId, uint256 price) external;

    // Maturity
    function matureProduct(uint256 productId) external;

    // View functions
    function getProduct(uint256 productId) external view returns (
        uint256 productId,
        string memory name,
        string memory description,
        uint8 productType,
        address[] memory underlyingAssets,
        uint256[] memory assetIds,
        uint256[] memory weights,
        address quoteAsset,
        uint256 maturity,
        uint256 capitalProtection,
        uint256 participationRate,
        uint256 couponRate,
        uint256 barrierLevel,
        uint8 barrierType,
        uint256 autocallTrigger,
        uint256 autocallFrequency,
        bool earlyRedemptionEnabled,
        uint256 managementFeeBps,
        uint256 performanceFeeBps,
        uint256 minInvestment,
        uint256 maxInvestment,
        uint256 subscriptionStart,
        uint256 subscriptionEnd,
        uint8 status,
        uint256 initialNav,
        uint256 totalSubscriptions,
        address feeRecipient,
        uint256 createdAt
    );

    function getProducts() external view returns (
        tuple(
            uint256 productId,
            string memory name,
            string memory description,
            uint8 productType,
            address[] memory underlyingAssets,
            uint256[] memory assetIds,
            uint256[] memory weights,
            address quoteAsset,
            uint256 maturity,
            uint256 capitalProtection,
            uint256 participationRate,
            uint256 couponRate,
            uint256 barrierLevel,
            uint8 barrierType,
            uint256 autocallTrigger,
            uint256 autocallFrequency,
            bool earlyRedemptionEnabled,
            uint256 managementFeeBps,
            uint256 performanceFeeBps,
            uint256 minInvestment,
            uint256 maxInvestment,
            uint256 subscriptionStart,
            uint256 subscriptionEnd,
            uint8 status,
            uint256 initialNav,
            uint256 totalSubscriptions,
            address feeRecipient,
            uint256 createdAt
        )[] memory
    );

    function getSubscription(uint256 subscriptionId) external view returns (
        uint256 subscriptionId,
        address investor,
        uint256 productId,
        uint256 investmentAmount,
        uint256 units,
        uint256 entryNav,
        uint256 currentNav,
        int256 unrealizedPnl,
        uint256 accruedCoupon,
        uint8 status,
        uint256 subscribedAt,
        uint256 updatedAt
    );

    function getInvestorSubscriptions(address investor) external view returns (uint256[] memory);

    function getNAVHistory(uint256 productId, uint256 limit) external view returns (
        uint256 productId,
        uint256 timestamp,
        uint256 nav,
        uint256[] memory underlyingPrices,
        uint256 totalAssets,
        uint256 totalLiabilities,
        uint256 sharesOutstanding
    )[] memory;

    function getProductUnderlyings(uint256 productId) external view returns (
        address[] memory assets,
        uint256[] memory assetIds,
        uint256[] memory weights,
        uint256[] memory initialPrices,
        uint256[] memory currentPrices,
        bool[] memory barrierHits
    );
}