// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IMessageRelay
 * @dev Interface for cross-chain message relay
 */
interface IMessageRelay {
    function sendMessage(string calldata destinationChain, bytes calldata message) external;
    function relayMessage(string calldata sourceChain, bytes calldata message) external;
    function getMessageStatus(bytes32 messageId) external view returns (uint8);
    function getMessageInfo(bytes32 messageId) external view returns (MessageInfo memory);
    function getChainId(string calldata chainName) external view returns (uint256);
    function getGatewayAddress(string calldata chainName) external view returns (address);

    struct MessageInfo {
        string sourceChain;
        bytes message;
        uint256 timestamp;
        uint8 status;
    }
}