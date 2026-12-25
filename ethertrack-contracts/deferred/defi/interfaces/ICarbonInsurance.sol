// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ICarbonInsurance {
    // Pool management
    function createPool(
        string memory name,
        string memory description,
        uint8[] memory coveredRisks,
        address[] memory coveredAssets,
        uint256[] memory assetIds,
        string[] memory registries,
        address quoteAsset,
        uint256 premiumRateBps,
        uint256 coverageLimit,
        uint256 deductible,
        uint256 policyDuration,
        uint256 claimWindow,
        uint256 assessmentPeriod,
        address payoutCurrency,
        address governanceToken,
        uint256 capitalRequirement,
        bool reinsuranceEnabled,
        uint256 reinsuranceThreshold
    ) external returns (uint256);

    function updatePool(uint256 poolId, uint256 premiumRateBps, uint256 coverageLimit, uint256 capitalRequirement, bool active) external;

    // Capital management
    function depositCapital(uint256 poolId, uint256 amount) external;
    function withdrawCapital(uint256 poolId, uint256 amount) external;
    function getPoolSolvency(uint256 poolId) external view returns (uint256);

    // Reinsurance
    function addReinsuranceContract(
        uint256 poolId,
        address reinsurer,
        uint256 maxCoverage,
        uint256 premiumShare,
        uint256 attachmentPoint,
        uint256 exhaustionPoint
    ) external returns (uint256);

    // Policy management
    function createPolicy(
        uint256 poolId,
        address coveredAsset,
        uint256 assetId,
        uint256 coverageAmount,
        uint256 deductible
    ) external returns (uint256);

    function payPremium(uint256 policyId) external;
    function cancelPolicy(uint256 policyId) external;

    // Claims
    function submitClaim(
        uint256 policyId,
        uint8 eventType,
        string memory eventDescription,
        uint256 eventDate,
        uint256 affectedAmount,
        uint256 claimedAmount,
        string[] memory evidence
    ) external returns (uint256);

    function assessClaim(uint256 claimId, uint8 status, string memory notes, uint256 payoutAmount) external;
    function payClaim(uint256 claimId) external;
    function disputeClaim(uint256 claimId) external;

    // View functions
    function getPool(uint256 poolId) external view returns (
        uint256 poolId,
        string memory name,
        string memory description,
        uint8[] memory coveredRisks,
        address[] memory coveredAssets,
        uint256[] memory assetIds,
        string[] memory registries,
        address quoteAsset,
        uint256 premiumRateBps,
        uint256 coverageLimit,
        uint256 deductible,
        uint256 policyDuration,
        uint256 claimWindow,
        uint256 assessmentPeriod,
        address payoutCurrency,
        address governanceToken,
        uint256 capitalRequirement,
        bool reinsuranceEnabled,
        uint256 reinsuranceThreshold,
        uint256 totalCapital,
        uint256 availableCapital,
        uint256 reservedCapital,
        uint256 totalPremiumsCollected,
        uint256 totalClaimsPaid,
        uint256 activePolicies,
        uint256 totalCoverage,
        bool active,
        uint256 createdAt
    );

    function getPools() external view returns (
        tuple(
            uint256 poolId,
            string memory name,
            string memory description,
            uint8[] memory coveredRisks,
            address[] memory coveredAssets,
            uint256[] memory assetIds,
            string[] memory registries,
            address quoteAsset,
            uint256 premiumRateBps,
            uint256 coverageLimit,
            uint256 deductible,
            uint256 policyDuration,
            uint256 claimWindow,
            uint256 assessmentPeriod,
            address payoutCurrency,
            address governanceToken,
            uint256 capitalRequirement,
            bool reinsuranceEnabled,
            uint256 reinsuranceThreshold,
            uint256 totalCapital,
            uint256 availableCapital,
            uint256 reservedCapital,
            uint256 totalPremiumsCollected,
            uint256 totalClaimsPaid,
            uint256 activePolicies,
            uint256 totalCoverage,
            bool active,
            uint256 createdAt
        )[] memory
    );

    function getPolicy(uint256 policyId) external view returns (
        uint256 policyId,
        uint256 poolId,
        address policyholder,
        address coveredAsset,
        uint256 assetId,
        uint256 coverageAmount,
        uint256 premium,
        bool premiumPaid,
        uint256 startDate,
        uint256 endDate,
        uint256 deductible,
        uint8 status,
        uint256 createdAt,
        uint256 updatedAt
    );

    function getPolicyholderPolicies(address policyholder) external view returns (uint256[] memory);

    function getClaim(uint256 claimId) external view returns (
        uint256 claimId,
        uint256 policyId,
        address claimant,
        uint8 eventType,
        string memory eventDescription,
        uint256 eventDate,
        uint256 affectedAmount,
        uint256 claimedAmount,
        string[] memory evidence,
        uint8 status,
        address assessor,
        string memory assessmentNotes,
        uint256 payoutAmount,
        bytes32 payoutTxHash,
        uint256 submittedAt,
        uint256 assessedAt,
        uint256 paidAt
    );

    function getClaimantClaims(address claimant) external view returns (uint256[] memory);

    function getReinsuranceContracts(uint256 poolId) external view returns (
        uint256 contractId,
        address reinsurer,
        uint256 poolId,
        uint256 maxCoverage,
        uint256 premiumShare,
        uint256 attachmentPoint,
        uint256 exhaustionPoint,
        bool active,
        uint256 createdAt
    )[] memory;

    function calculatePremium(uint256 poolId, uint256 coverageAmount, uint256 duration) external view returns (uint256);
}