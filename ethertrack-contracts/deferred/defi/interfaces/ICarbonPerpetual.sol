// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ICarbonPerpetual {
    // Market management
    function createMarket(
        address underlyingAsset,
        uint256 assetId,
        address quoteAsset,
        uint256 fundingRateCap,
        uint256 fundingInterval,
        uint256 markPriceSource,
        address oracle,
        uint256 twapWindow,
        uint256 maintenanceMarginRatio,
        uint256 initialMarginRatio,
        uint256 maxLeverage,
        uint256 tickSize,
        uint256 lotSize,
        uint256 makerFeeBps,
        uint256 takerFeeBps,
        address insuranceFund,
        bool autoDeleveragingEnabled
    ) external returns (uint256);

    function updateMarket(uint256 marketId, uint256 fundingRateCap, uint256 maintenanceMarginRatio, uint256 initialMarginRatio, uint256 maxLeverage, bool active) external;

    // Position management
    function openPosition(uint256 marketId, bool isLong, uint256 size, uint256 margin, uint256 leverage) external returns (uint256);
    function closePosition(uint256 positionId) external;
    function addMargin(uint256 positionId, uint256 amount) external;

    // Order management
    function placeOrder(
        uint256 marketId,
        bool isBuy,
        uint8 orderType,
        uint256 size,
        uint256 price,
        uint256 stopPrice,
        bool reduceOnly,
        bool postOnly,
        uint8 timeInForce
    ) external returns (uint256);

    function cancelOrder(uint256 orderId) external;

    // Funding rates
    function updateFundingRate(uint256 marketId) external;
    function settleFunding(uint256 positionId) external;

    // Liquidation
    function liquidate(uint256 positionId) external;
    function autoDeleverage(uint256 marketId) external;

    // Price updates
    function updateMarkPrice(uint256 marketId, uint256 markPrice, uint256 indexPrice) external;

    // Insurance fund
    function depositToInsuranceFund(uint256 marketId, uint256 amount) external;
    function withdrawFromInsuranceFund(uint256 marketId, uint256 amount) external;

    // View functions
    function getMarket(uint256 marketId) external view returns (
        uint256 marketId,
        address underlyingAsset,
        uint256 assetId,
        address quoteAsset,
        uint256 fundingRateCap,
        uint256 fundingInterval,
        uint256 markPriceSource,
        address oracle,
        uint256 twapWindow,
        uint256 maintenanceMarginRatio,
        uint256 initialMarginRatio,
        uint256 maxLeverage,
        uint256 tickSize,
        uint256 lotSize,
        uint256 makerFeeBps,
        uint256 takerFeeBps,
        address insuranceFund,
        bool autoDeleveragingEnabled,
        bool active,
        uint256 createdAt
    );

    function getMarkets() external view returns (tuple(
        uint256 marketId,
        address underlyingAsset,
        uint256 assetId,
        address quoteAsset,
        uint256 fundingRateCap,
        uint256 fundingInterval,
        uint256 markPriceSource,
        address oracle,
        uint256 twapWindow,
        uint256 maintenanceMarginRatio,
        uint256 initialMarginRatio,
        uint256 maxLeverage,
        uint256 tickSize,
        uint256 lotSize,
        uint256 makerFeeBps,
        uint256 takerFeeBps,
        address insuranceFund,
        bool autoDeleveragingEnabled,
        bool active,
        uint256 createdAt
    )[] memory);

    function getMarket(uint256 marketId) external view returns (
        uint256 marketId,
        address underlyingAsset,
        uint256 assetId,
        address quoteAsset,
        uint256 fundingRateCap,
        uint256 fundingInterval,
        uint256 markPriceSource,
        address oracle,
        uint256 twapWindow,
        uint256 maintenanceMarginRatio,
        uint256 initialMarginRatio,
        uint256 maxLeverage,
        uint256 tickSize,
        uint256 lotSize,
        uint256 makerFeeBps,
        uint256 takerFeeBps,
        address insuranceFund,
        bool autoDeleveragingEnabled,
        bool active,
        uint256 createdAt
    );

    function getPosition(uint256 positionId) external view returns (
        uint256 positionId,
        address trader,
        uint256 marketId,
        bool isLong,
        uint256 size,
        uint256 entryPrice,
        uint256 markPrice,
        int256 unrealizedPnl,
        int256 realizedPnl,
        uint256 margin,
        uint256 leverage,
        uint256 liquidationPrice,
        int256 fundingPaid,
        uint256 lastFundingTime,
        uint256 openedAt,
        uint256 updatedAt,
        uint8 status
    );

    function getTraderPositions(address trader) external view returns (uint256[] memory);

    function getOrder(uint256 orderId) external view returns (
        uint256 orderId,
        address trader,
        uint256 marketId,
        bool isBuy,
        uint8 orderType,
        uint256 size,
        uint256 price,
        uint256 stopPrice,
        bool reduceOnly,
        bool postOnly,
        uint8 timeInForce,
        uint8 status,
        uint256 filledSize,
        uint256 avgFillPrice,
        uint256 feePaid,
        uint256 createdAt,
        uint256 updatedAt
    );

    function getTraderOrders(address trader) external view returns (uint256[] memory);

    function getFundingHistory(uint256 marketId, uint256 limit) external view returns (
        uint256 marketId,
        uint256 timestamp,
        int256 fundingRate,
        uint256 markPrice,
        uint256 indexPrice,
        int256 premiumIndex,
        uint256 nextFundingTime
    )[] memory;

    function getMarkPrice(uint256 marketId) external view returns (uint256);
    function getIndexPrice(uint256 marketId) external view returns (uint256);
}