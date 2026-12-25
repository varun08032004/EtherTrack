// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ICCTSOffsetToken
 * @dev Interface for the CCTS Offset Token (ERC-1155)
 */
interface ICCTSOffsetToken {
    function mint(uint256 batchId, address to, uint256 amount) external;
    function burn(uint256 batchId, uint256 amount, string calldata reason) external;
    function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes calldata data) external;
    function safeBatchTransferFrom(address from, address to, uint256[] calldata ids, uint256[] calldata amounts, bytes calldata data) external;
    function balanceOf(address account, uint256 id) external view returns (uint256);
    function balanceOfBatch(address[] calldata accounts, uint256[] calldata ids) external view returns (uint256[] memory);
    function totalSupply(uint256 id) external view returns (uint256);
    function exists(uint256 id) external view returns (bool);
    function isComplianceEligible(uint256 batchId) external view returns (bool);
    function getBatchInfo(uint256 batchId) external view returns (
        string memory name,
        string memory standard,
        uint256 vintage,
        uint256 totalSupply,
        uint256 availableSupply,
        uint256 retiredSupply,
        string memory registry,
        string memory methodology,
        string memory projectType,
        string memory geography,
        bool complianceEligible,
        bool active
    );
    function getBatchBalance(address account, uint256 batchId) external view returns (uint256);
    function getBatchTotalSupply(uint256 batchId) external view returns (uint256);
    function getBatchAvailableSupply(uint256 batchId) external view returns (uint256);
    function getBatchRetiredSupply(uint256 batchId) external view returns (uint256);
    function isBatchActive(uint256 batchId) external view returns (bool);
    function getTotalSupply() external view returns (uint256);
    function getTotalBatches() external view returns (uint256);
    function getAllActiveBatches() external view returns (uint256[] memory);
}