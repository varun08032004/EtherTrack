// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ICarbonPool {
    // Pool management
    function createPool(
        string memory name,
        string memory description,
        address[] memory acceptedTokens,
        uint256[] memory tokenWeights,
        uint256 managementFeeBps,
        uint256 performanceFeeBps,
        uint256 minDeposit,
        uint256 maxDeposit,
        address feeRecipient
    ) external returns (uint256);

    function updatePool(uint256 poolId, uint256 managementFeeBps, uint256 performanceFeeBps, bool active) external;

    // Deposit & Withdraw
    function deposit(uint256 poolId, address token, uint256 amount) external returns (uint256 shares);
    function withdraw(uint256 poolId, uint256 shares) external;

    // Rebalancing
    function rebalance(uint256 poolId) external;
    function updateTokenWeights(uint256 poolId, address[] memory tokens, uint256[] memory weights) external;

    // Fee management
    function claimManagementFees(uint256 poolId) external;
    function claimPerformanceFees(uint256 poolId) external;

    // View functions
    function getPool(uint256 poolId) external view returns (
        uint256 poolId,
        string memory name,
        string memory description,
        address[] memory acceptedTokens,
        uint256[] memory tokenWeights,
        uint256 managementFeeBps,
        uint256 performanceFeeBps,
        uint256 minDeposit,
        uint256 maxDeposit,
        uint256 totalValueLocked,
        uint256 totalShares,
        address feeRecipient,
        uint256 managementFeeAccrued,
        uint256 performanceFeeAccrued,
        bool active,
        uint256 createdAt
    );

    function getPools() external view returns (
        tuple(
            uint256 poolId,
            string memory name,
            string memory description,
            address[] memory acceptedTokens,
            uint256[] memory tokenWeights,
            uint256 managementFeeBps,
            uint256 performanceFeeBps,
            uint256 minDeposit,
            uint256 maxDeposit,
            uint256 totalValueLocked,
            uint256 totalShares,
            address feeRecipient,
            uint256 managementFeeAccrued,
            uint256 performanceFeeAccrued,
            bool active,
            uint256 createdAt
        )[] memory
    );

    function getUserShares(uint256 poolId, address user) external view returns (uint256);
    function getUserDeposits(uint256 poolId, address user) external view returns (address[] memory tokens, uint256[] memory amounts);

    function getPoolNAV(uint256 poolId) external view returns (uint256);
    function getPoolPerformance(uint256 poolId) external view returns (int256);
}