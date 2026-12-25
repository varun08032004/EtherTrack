// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ICCTSRegistry
 * @dev Interface for the CCTS Registry contract
 */
interface ICCTSRegistry {
    function registerOffsetCCC(uint256 batchId, uint256 amount, address recipient) external returns (uint256);
    function isComplianceEligible(uint256 batchId) external view returns (bool);
    function surrenderCCC(uint256 amount, string calldata reason) external;
}