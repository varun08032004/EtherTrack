// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ERC4626
 * @dev Minimal ERC4626 Tokenized Vault implementation
 * Based on OpenZeppelin's ERC4626 (moved to separate package in v5.0.0)
 */
abstract contract ERC4626 {
    event Deposit(address indexed caller, address indexed owner, uint256 assets, uint256 shares);
    event Withdraw(address indexed caller, address indexed receiver, address indexed owner, uint256 assets, uint256 shares);

    // ERC20 interface (required for ERC4626)
    function totalSupply() public view virtual returns (uint256);
    function balanceOf(address account) public view virtual returns (uint256);
    function transfer(address to, uint256 amount) public virtual returns (bool);
    function allowance(address owner, address spender) public view virtual returns (uint256);
    function approve(address spender, uint256 amount) public virtual returns (bool);
    function transferFrom(address from, address to, uint256 amount) public virtual returns (bool);

    // ERC4626 interface
    function asset() public view virtual returns (address);
    function totalAssets() public view virtual returns (uint256);
    function convertToShares(uint256 assets) public view virtual returns (uint256);
    function convertToAssets(uint256 shares) public view virtual returns (uint256);
    function maxDeposit(address receiver) public view virtual returns (uint256);
    function previewDeposit(uint256 assets) public view virtual returns (uint256);
    function deposit(uint256 assets, address receiver) public virtual returns (uint256 shares);
    function mint(uint256 shares, address receiver) public virtual returns (uint256 assets);
    function maxWithdraw(address receiver) public view virtual returns (uint256);
    function previewWithdraw(uint256 assets) public view virtual returns (uint256);
    function withdraw(uint256 assets, address receiver, address owner) public virtual returns (uint256 shares);
    function redeem(uint256 shares, address receiver, address owner) public virtual returns (uint256 assets);
}