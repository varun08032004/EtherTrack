// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ICarbonBridge
 * @dev Interface for the Carbon Bridge contract
 * Extends ICrossChainBridge for bridge operations
 */
interface ICarbonBridge {
    function lockCredits(uint256 batchId, uint256 amount, string calldata destinationAddress) external returns (uint256);
    function unlockCredits(uint256 lockId, string calldata reason) external;
    function claimLock(uint256 lockId, bytes32 ethTxHash) external;
    function forceUnlock(uint256 lockId, string calldata reason) external;
    function pause() external;
    function unpause() external;
}