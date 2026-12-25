// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title CCTSOffsetToken
 * @dev ERC-20 token representing CCTS Offset Carbon Credit Certificates.
 * Used for voluntary offsetting within the CCTS framework.
 */
contract CCTSOffsetToken is ERC20, ERC20Burnable, Ownable, AccessControl, Pausable, ReentrancyGuard {

    // Role definitions
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant BURNER_ROLE = keccak256("BURNER_ROLE");
    bytes32 public constant REGISTRY_ADMIN_ROLE = keccak256("REGISTRY_ADMIN_ROLE");
    bytes32 public constant EMERGENCY_GUARDIAN_ROLE = keccak256("EMERGENCY_GUARDIAN_ROLE");

    // State
    mapping(uint256 => BatchInfo) public batches;
    mapping(uint256 => mapping(address => uint256)) public holdings;
    mapping(uint256 => uint256) public totalSupply_;
    uint256 public nextBatchId;

    // Events
    event BatchCreated(
        uint256 indexed batchId,
        string name,
        string standard,
        uint256 vintage,
        uint256 totalSupply,
        string registry
    );

    event CreditsMinted(
        uint256 indexed batchId,
        address indexed to,
        uint256 amount,
        string reason
    );

    event CreditsBurned(
        uint256 indexed batchId,
        address indexed from,
        uint256 amount,
        string reason
    );

    event CreditsTransferred(
        uint256 indexed batchId,
        address indexed from,
        address indexed to,
        uint256 amount
    );

    event CreditsRetired(
        uint256 indexed batchId,
        address indexed retiredBy,
        uint256 amount,
        string reason
    );

    event BatchComplianceUpdated(
        uint256 indexed batchId,
        bool eligible
    );

    // Batch info
    struct BatchInfo {
        string name;
        string standard;
        uint256 vintage;
        uint256 totalSupply;
        uint256 availableSupply;
        uint256 retiredSupply;
        string registry;
        string registryProjectId;
        string methodology;
        string projectType;
        string geography;
        bool complianceEligible; // CCTS compliance eligibility
        bool active;
    }

    // Allowances for ERC20-style transfers (per batch)
    mapping(uint256 => mapping(address => mapping(address => uint256))) public batchAllowance;

    // Events (ERC1155-style, not used for ERC20 but kept for compatibility)
    event TransferSingle(address indexed operator, address indexed from, address indexed to, uint256 id, uint256 value);
    event TransferBatch(address indexed operator, address indexed from, address indexed to, uint256[] ids, uint256[] values);
    event ApprovalForAll(address indexed account, address indexed operator, bool approved);

    constructor(address initialOwner) ERC20("CCTS Offset Token", "cCTS") Ownable(initialOwner) {
        _setRoleAdmin(MINTER_ROLE, DEFAULT_ADMIN_ROLE);
        _setRoleAdmin(BURNER_ROLE, DEFAULT_ADMIN_ROLE);
        _setRoleAdmin(REGISTRY_ADMIN_ROLE, DEFAULT_ADMIN_ROLE);
        _setRoleAdmin(EMERGENCY_GUARDIAN_ROLE, DEFAULT_ADMIN_ROLE);
    }

    // ==================== BATCH MANAGEMENT ====================

    function createBatch(
        string memory name,
        string memory standard,
        uint256 vintage,
        uint256 totalSupply,
        string memory registry,
        string memory registryProjectId,
        string memory methodology,
        string memory projectType,
        string memory geography,
        bool complianceEligible
    ) external onlyRole(MINTER_ROLE) returns (uint256) {
        uint256 batchId = nextBatchId++;
        batches[batchId] = BatchInfo({
            name: name,
            standard: standard,
            vintage: vintage,
            totalSupply: totalSupply,
            availableSupply: totalSupply,
            retiredSupply: 0,
            registry: registry,
            registryProjectId: registryProjectId,
            methodology: methodology,
            projectType: projectType,
            geography: geography,
            complianceEligible: complianceEligible,
            active: true
        });
        totalSupply_[batchId] = totalSupply;
        emit BatchCreated(batchId, name, standard, vintage, totalSupply, registry);
        return batchId;
    }

    // ==================== BATCH-SPECIFIC TOKEN OPERATIONS ====================

    function transferFromBatch(uint256 batchId, address from, address to, uint256 amount) internal {
        require(batchAllowance[batchId][from][msg.sender] >= amount, "Insufficient allowance");
        require(holdings[batchId][from] >= amount, "Insufficient balance");
        require(to != address(0), "Invalid recipient");

        batchAllowance[batchId][from][msg.sender] -= amount;
        holdings[batchId][from] -= amount;
        holdings[batchId][to] += amount;

        emit CreditsTransferred(batchId, from, to, amount);
    }

    function transferBatch(uint256 batchId, address from, address to, uint256 amount) external {
        require(holdings[batchId][from] >= amount, "Insufficient balance");
        require(to != address(0), "Invalid recipient");

        holdings[batchId][from] -= amount;
        holdings[batchId][to] += amount;

        emit CreditsTransferred(batchId, from, to, amount);
    }

    function mint(uint256 batchId, address to, uint256 amount, string memory reason) external onlyRole(MINTER_ROLE) {
        require(batches[batchId].active, "Batch not active");
        require(to != address(0), "Invalid recipient");
        require(amount > 0, "Amount must be positive");

        totalSupply_[batchId] += amount;
        holdings[batchId][to] += amount;
        _mint(to, amount);

        emit CreditsMinted(batchId, to, amount, reason);
    }

    function burn(uint256 batchId, address from, uint256 amount, string memory reason) external onlyRole(BURNER_ROLE) {
        require(holdings[batchId][from] >= amount, "Insufficient balance");
        holdings[batchId][from] -= amount;
        _burn(from, amount);
        emit CreditsBurned(batchId, from, amount, reason);
    }

    function retire(uint256 batchId, uint256 amount, string memory reason) external {
        require(holdings[batchId][msg.sender] >= amount, "Insufficient balance");
        require(batches[batchId].active, "Batch not active");

        holdings[batchId][msg.sender] -= amount;
        totalSupply_[batchId] -= amount;
        batches[batchId].retiredSupply += amount;
        batches[batchId].availableSupply -= amount;
        _burn(msg.sender, amount);

        emit CreditsRetired(batchId, msg.sender, amount, reason);
    }

    function setComplianceEligible(uint256 batchId, bool eligible) external onlyRole(REGISTRY_ADMIN_ROLE) {
        batches[batchId].complianceEligible = eligible;
        emit BatchComplianceUpdated(batchId, eligible);
    }

    function setBatchActive(uint256 batchId, bool active) external onlyRole(REGISTRY_ADMIN_ROLE) {
        batches[batchId].active = active;
    }

    function getBatchInfo(uint256 batchId) external view returns (BatchInfo memory) {
        return batches[batchId];
    }

    function getHoldings(uint256 batchId, address account) external view returns (uint256) {
        return holdings[batchId][account];
    }

    function getAllowance(uint256 batchId, address owner, address spender) external view returns (uint256) {
        return batchAllowance[batchId][owner][spender];
    }

    function approve(uint256 batchId, address spender, uint256 amount) external {
        batchAllowance[batchId][msg.sender][spender] = amount;
    }

    function totalSupplyBatch(uint256 batchId) external view returns (uint256) {
        return totalSupply_[batchId];
    }

    function balanceOfBatch(uint256 batchId, address account) external view returns (uint256) {
        return holdings[batchId][account];
    }

    function batchExists(uint256 batchId) external view returns (bool) {
        return batches[batchId].totalSupply > 0;
    }

    function getBatchCount() external view returns (uint256) {
        return nextBatchId;
    }

    // ==================== ERC20 OVERRIDES ====================
    // Delegate to batch 1 for standard ERC20 compatibility

    function totalSupply() public view override returns (uint256) {
        return totalSupply_[1];
    }

    function balanceOf(address account) public view override returns (uint256) {
        return holdings[1][account];
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        transferFromBatch(1, msg.sender, to, amount);
        return true;
    }

    function allowance(address owner, address spender) public view override returns (uint256) {
        return batchAllowance[1][owner][spender];
    }

    function approve(address spender, uint256 amount) public override returns (bool) {
        batchAllowance[1][msg.sender][spender] = amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        transferFromBatch(1, from, to, amount);
        return true;
    }
}