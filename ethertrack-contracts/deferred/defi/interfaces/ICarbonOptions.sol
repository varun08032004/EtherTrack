// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ICarbonOptions {
    // Market management
    function createMarket(
        address underlyingAsset,
        uint256 assetId,
        address quoteAsset,
        bool optionStyle,
        bool settlementType,
        uint256 minOrderSize,
        uint256 tickSize,
        uint256 makerFeeBps,
        uint256 takerFeeBps,
        uint256 exerciseFeeBps
    ) external returns (uint256);

    function createSeries(
        uint256 marketId,
        bool isCall,
        uint256 strikePrice,
        uint256 expiry
    ) external returns (uint256);

    // Position management
    function openPosition(uint256 seriesId, bool isLong, uint256 size, uint256 premium) external returns (uint256);
    function closePosition(uint256 positionId) external;

    // Order management
    function placeOrder(
        uint256 seriesId,
        bool isBuy,
        uint8 orderType,
        uint256 size,
        uint256 price,
        bool reduceOnly
    ) external returns (uint256);

    function cancelOrder(uint256 orderId) external;

    // Exercise
    function exerciseOption(uint256 seriesId, uint256 size) external returns (uint256);
    function processPhysicalExercise(uint256 requestId) external;

    // Price & Greeks updates
    function updateUnderlyingPrice(uint256 seriesId, uint256 price) external;
    function updateSeriesPremium(uint256 seriesId, uint256 premium, uint256 impliedVol) external;

    // Expiry
    function expireSeries(uint256 seriesId) external;

    // View functions
    function getMarket(uint256 marketId) external view returns (
        uint256 marketId,
        address underlyingAsset,
        uint256 assetId,
        address quoteAsset,
        bool optionStyle,
        bool settlementType,
        uint256 minOrderSize,
        uint256 tickSize,
        uint256 makerFeeBps,
        uint256 takerFeeBps,
        uint256 exerciseFeeBps,
        bool active,
        uint256 createdAt
    );

    function getSeries(uint256 seriesId) external view returns (
        uint256 seriesId,
        uint256 marketId,
        bool isCall,
        uint256 strikePrice,
        uint256 expiry,
        uint256 size,
        uint256 premium,
        uint256 impliedVolatility,
        int256 delta,
        int256 gamma,
        int256 theta,
        int256 vega,
        int256 rho,
        uint256 underlyingPrice,
        uint8 status,
        uint256 createdAt
    );

    function getMarketSeries(uint256 marketId) external view returns (uint256[] memory);

    function getPosition(uint256 positionId) external view returns (
        uint256 positionId,
        address trader,
        uint256 seriesId,
        bool isLong,
        uint256 size,
        uint256 entryPremium,
        uint256 currentPremium,
        int256 unrealizedPnl,
        int256 deltaExposure,
        int256 gammaExposure,
        int256 vegaExposure,
        uint256 openedAt,
        uint256 updatedAt
    );

    function getTraderPositions(address trader) external view returns (uint256[] memory);

    function getOrder(uint256 orderId) external view returns (
        uint256 orderId,
        address trader,
        uint256 seriesId,
        bool isBuy,
        uint8 orderType,
        uint256 size,
        uint256 price,
        bool reduceOnly,
        uint8 status,
        uint256 filledSize,
        uint256 avgFillPrice,
        uint256 feePaid,
        uint256 createdAt,
        uint256 updatedAt
    );

    function getTraderOrders(address trader) external view returns (uint256[] memory);

    function getUnderlyingPrice(uint256 seriesId) external view returns (uint256);
    function getExerciseRequest(uint256 requestId) external view returns (
        uint256 requestId,
        address holder,
        uint256 seriesId,
        uint256 size,
        uint256 timestamp,
        uint8 status
    );
}