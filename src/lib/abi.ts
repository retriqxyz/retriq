// Generated from src/lib/contracts/artifacts.json (RetriqReceiptBook ABI). Regenerate after a contract change.
export const BOOK_ABI = [
 {
  "type": "function",
  "name": "CLOSE_GRACE",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint64",
    "internalType": "uint64"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "DOMAIN_SEPARATOR",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "bytes32",
    "internalType": "bytes32"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MAX_ATTEMPTS",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint32",
    "internalType": "uint32"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MAX_BATCH",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MAX_BUDGET_UNITS",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint64",
    "internalType": "uint64"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MAX_INPUT_BYTES",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MAX_PRICE_PER_UNIT",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint128",
    "internalType": "uint128"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MAX_SCRIPT_BYTES",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MAX_TASK_DURATION",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint64",
    "internalType": "uint64"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "MIN_TASK_DURATION",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint64",
    "internalType": "uint64"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "RECEIPT_TYPEHASH",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "bytes32",
    "internalType": "bytes32"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "STATE_CLOSED",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint8",
    "internalType": "uint8"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "STATE_EXHAUSTED",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint8",
    "internalType": "uint8"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "STATE_OPEN",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint8",
    "internalType": "uint8"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "STATE_SUCCEEDED",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint8",
    "internalType": "uint8"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "STATUS_FAILED",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint8",
    "internalType": "uint8"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "STATUS_HALTED",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint8",
    "internalType": "uint8"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "STATUS_SUCCEEDED",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint8",
    "internalType": "uint8"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "checkOpen",
  "inputs": [
   {
    "name": "scriptLength",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "inputLength",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "runner",
    "type": "address",
    "internalType": "address"
   },
   {
    "name": "budgetUnits",
    "type": "uint64",
    "internalType": "uint64"
   },
   {
    "name": "maxUnitsPerAttempt",
    "type": "uint64",
    "internalType": "uint64"
   },
   {
    "name": "maxAttempts",
    "type": "uint32",
    "internalType": "uint32"
   },
   {
    "name": "pricePerUnit",
    "type": "uint128",
    "internalType": "uint128"
   },
   {
    "name": "deadline",
    "type": "uint64",
    "internalType": "uint64"
   },
   {
    "name": "value",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "outputs": [
   {
    "name": "reasons",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "checkReceipt",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "r",
    "type": "tuple",
    "internalType": "struct RetriqReceiptBook.Receipt",
    "components": [
     {
      "name": "taskId",
      "type": "uint256",
      "internalType": "uint256"
     },
     {
      "name": "attempt",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "scriptHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "inputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "computeUnits",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "cost",
      "type": "uint128",
      "internalType": "uint128"
     },
     {
      "name": "status",
      "type": "uint8",
      "internalType": "uint8"
     },
     {
      "name": "outputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "durationMs",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "runner",
      "type": "address",
      "internalType": "address"
     }
    ]
   },
   {
    "name": "sig",
    "type": "bytes",
    "internalType": "bytes"
   }
  ],
  "outputs": [
   {
    "name": "reasons",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "close",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "outputs": [],
  "stateMutability": "nonpayable"
 },
 {
  "type": "function",
  "name": "contest",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "attempt",
    "type": "uint32",
    "internalType": "uint32"
   },
   {
    "name": "note",
    "type": "string",
    "internalType": "string"
   }
  ],
  "outputs": [],
  "stateMutability": "nonpayable"
 },
 {
  "type": "function",
  "name": "eip712Domain",
  "inputs": [],
  "outputs": [
   {
    "name": "fields",
    "type": "bytes1",
    "internalType": "bytes1"
   },
   {
    "name": "name",
    "type": "string",
    "internalType": "string"
   },
   {
    "name": "version",
    "type": "string",
    "internalType": "string"
   },
   {
    "name": "chainId",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "verifyingContract",
    "type": "address",
    "internalType": "address"
   },
   {
    "name": "salt",
    "type": "bytes32",
    "internalType": "bytes32"
   },
   {
    "name": "extensions",
    "type": "uint256[]",
    "internalType": "uint256[]"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "getAttempt",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "attempt",
    "type": "uint32",
    "internalType": "uint32"
   }
  ],
  "outputs": [
   {
    "name": "",
    "type": "tuple",
    "internalType": "struct RetriqReceiptBook.Attempt",
    "components": [
     {
      "name": "computeUnits",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "status",
      "type": "uint8",
      "internalType": "uint8"
     },
     {
      "name": "contested",
      "type": "bool",
      "internalType": "bool"
     },
     {
      "name": "durationMs",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "recordedAt",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "cost",
      "type": "uint128",
      "internalType": "uint128"
     },
     {
      "name": "outputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "digest",
      "type": "bytes32",
      "internalType": "bytes32"
     }
    ]
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "getAttempts",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "outputs": [
   {
    "name": "out",
    "type": "tuple[]",
    "internalType": "struct RetriqReceiptBook.Attempt[]",
    "components": [
     {
      "name": "computeUnits",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "status",
      "type": "uint8",
      "internalType": "uint8"
     },
     {
      "name": "contested",
      "type": "bool",
      "internalType": "bool"
     },
     {
      "name": "durationMs",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "recordedAt",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "cost",
      "type": "uint128",
      "internalType": "uint128"
     },
     {
      "name": "outputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "digest",
      "type": "bytes32",
      "internalType": "bytes32"
     }
    ]
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "getTask",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "outputs": [
   {
    "name": "",
    "type": "tuple",
    "internalType": "struct RetriqReceiptBook.Task",
    "components": [
     {
      "name": "developer",
      "type": "address",
      "internalType": "address"
     },
     {
      "name": "budgetUnits",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "maxAttempts",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "runner",
      "type": "address",
      "internalType": "address"
     },
     {
      "name": "unitsUsed",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "attempts",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "maxUnitsPerAttempt",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "finalAttempt",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "state",
      "type": "uint8",
      "internalType": "uint8"
     },
     {
      "name": "pricePerUnit",
      "type": "uint128",
      "internalType": "uint128"
     },
     {
      "name": "escrow",
      "type": "uint128",
      "internalType": "uint128"
     },
     {
      "name": "deadline",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "openedAt",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "meterVersion",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "scriptHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "inputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     }
    ]
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "nextAllowance",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "outputs": [
   {
    "name": "",
    "type": "uint64",
    "internalType": "uint64"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "openTask",
  "inputs": [
   {
    "name": "script",
    "type": "bytes",
    "internalType": "bytes"
   },
   {
    "name": "input",
    "type": "bytes",
    "internalType": "bytes"
   },
   {
    "name": "runner",
    "type": "address",
    "internalType": "address"
   },
   {
    "name": "budgetUnits",
    "type": "uint64",
    "internalType": "uint64"
   },
   {
    "name": "maxUnitsPerAttempt",
    "type": "uint64",
    "internalType": "uint64"
   },
   {
    "name": "maxAttempts",
    "type": "uint32",
    "internalType": "uint32"
   },
   {
    "name": "pricePerUnit",
    "type": "uint128",
    "internalType": "uint128"
   },
   {
    "name": "deadline",
    "type": "uint64",
    "internalType": "uint64"
   },
   {
    "name": "meterVersion",
    "type": "uint32",
    "internalType": "uint32"
   }
  ],
  "outputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "payable"
 },
 {
  "type": "function",
  "name": "owed",
  "inputs": [
   {
    "name": "",
    "type": "address",
    "internalType": "address"
   }
  ],
  "outputs": [
   {
    "name": "",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "receiptDigest",
  "inputs": [
   {
    "name": "r",
    "type": "tuple",
    "internalType": "struct RetriqReceiptBook.Receipt",
    "components": [
     {
      "name": "taskId",
      "type": "uint256",
      "internalType": "uint256"
     },
     {
      "name": "attempt",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "scriptHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "inputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "computeUnits",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "cost",
      "type": "uint128",
      "internalType": "uint128"
     },
     {
      "name": "status",
      "type": "uint8",
      "internalType": "uint8"
     },
     {
      "name": "outputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "durationMs",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "runner",
      "type": "address",
      "internalType": "address"
     }
    ]
   }
  ],
  "outputs": [
   {
    "name": "",
    "type": "bytes32",
    "internalType": "bytes32"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "remainingUnits",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "outputs": [
   {
    "name": "",
    "type": "uint64",
    "internalType": "uint64"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "settle",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "outputs": [],
  "stateMutability": "nonpayable"
 },
 {
  "type": "function",
  "name": "submitReceipts",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "rs",
    "type": "tuple[]",
    "internalType": "struct RetriqReceiptBook.Receipt[]",
    "components": [
     {
      "name": "taskId",
      "type": "uint256",
      "internalType": "uint256"
     },
     {
      "name": "attempt",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "scriptHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "inputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "computeUnits",
      "type": "uint64",
      "internalType": "uint64"
     },
     {
      "name": "cost",
      "type": "uint128",
      "internalType": "uint128"
     },
     {
      "name": "status",
      "type": "uint8",
      "internalType": "uint8"
     },
     {
      "name": "outputHash",
      "type": "bytes32",
      "internalType": "bytes32"
     },
     {
      "name": "durationMs",
      "type": "uint32",
      "internalType": "uint32"
     },
     {
      "name": "runner",
      "type": "address",
      "internalType": "address"
     }
    ]
   },
   {
    "name": "sigs",
    "type": "bytes[]",
    "internalType": "bytes[]"
   }
  ],
  "outputs": [],
  "stateMutability": "nonpayable"
 },
 {
  "type": "function",
  "name": "taskCount",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "totalEscrow",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "totalOwed",
  "inputs": [],
  "outputs": [
   {
    "name": "",
    "type": "uint256",
    "internalType": "uint256"
   }
  ],
  "stateMutability": "view"
 },
 {
  "type": "function",
  "name": "withdraw",
  "inputs": [],
  "outputs": [],
  "stateMutability": "nonpayable"
 },
 {
  "type": "event",
  "name": "AttemptContested",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "indexed": true,
    "internalType": "uint256"
   },
   {
    "name": "attempt",
    "type": "uint32",
    "indexed": true,
    "internalType": "uint32"
   },
   {
    "name": "noteHash",
    "type": "bytes32",
    "indexed": false,
    "internalType": "bytes32"
   },
   {
    "name": "note",
    "type": "string",
    "indexed": false,
    "internalType": "string"
   }
  ],
  "anonymous": false
 },
 {
  "type": "event",
  "name": "CloseRequested",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "indexed": true,
    "internalType": "uint256"
   },
   {
    "name": "deadline",
    "type": "uint64",
    "indexed": false,
    "internalType": "uint64"
   }
  ],
  "anonymous": false
 },
 {
  "type": "event",
  "name": "ReceiptRecorded",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "indexed": true,
    "internalType": "uint256"
   },
   {
    "name": "attempt",
    "type": "uint32",
    "indexed": true,
    "internalType": "uint32"
   },
   {
    "name": "status",
    "type": "uint8",
    "indexed": false,
    "internalType": "uint8"
   },
   {
    "name": "computeUnits",
    "type": "uint64",
    "indexed": false,
    "internalType": "uint64"
   },
   {
    "name": "cost",
    "type": "uint128",
    "indexed": false,
    "internalType": "uint128"
   },
   {
    "name": "outputHash",
    "type": "bytes32",
    "indexed": false,
    "internalType": "bytes32"
   },
   {
    "name": "durationMs",
    "type": "uint32",
    "indexed": false,
    "internalType": "uint32"
   },
   {
    "name": "digest",
    "type": "bytes32",
    "indexed": false,
    "internalType": "bytes32"
   }
  ],
  "anonymous": false
 },
 {
  "type": "event",
  "name": "TaskFinished",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "indexed": true,
    "internalType": "uint256"
   },
   {
    "name": "state",
    "type": "uint8",
    "indexed": false,
    "internalType": "uint8"
   },
   {
    "name": "finalAttempt",
    "type": "uint32",
    "indexed": false,
    "internalType": "uint32"
   },
   {
    "name": "unitsUsed",
    "type": "uint64",
    "indexed": false,
    "internalType": "uint64"
   },
   {
    "name": "refunded",
    "type": "uint128",
    "indexed": false,
    "internalType": "uint128"
   }
  ],
  "anonymous": false
 },
 {
  "type": "event",
  "name": "TaskOpened",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "indexed": true,
    "internalType": "uint256"
   },
   {
    "name": "developer",
    "type": "address",
    "indexed": true,
    "internalType": "address"
   },
   {
    "name": "runner",
    "type": "address",
    "indexed": true,
    "internalType": "address"
   },
   {
    "name": "scriptHash",
    "type": "bytes32",
    "indexed": false,
    "internalType": "bytes32"
   },
   {
    "name": "inputHash",
    "type": "bytes32",
    "indexed": false,
    "internalType": "bytes32"
   },
   {
    "name": "budgetUnits",
    "type": "uint64",
    "indexed": false,
    "internalType": "uint64"
   },
   {
    "name": "maxUnitsPerAttempt",
    "type": "uint64",
    "indexed": false,
    "internalType": "uint64"
   },
   {
    "name": "maxAttempts",
    "type": "uint32",
    "indexed": false,
    "internalType": "uint32"
   },
   {
    "name": "pricePerUnit",
    "type": "uint128",
    "indexed": false,
    "internalType": "uint128"
   },
   {
    "name": "deadline",
    "type": "uint64",
    "indexed": false,
    "internalType": "uint64"
   },
   {
    "name": "meterVersion",
    "type": "uint32",
    "indexed": false,
    "internalType": "uint32"
   }
  ],
  "anonymous": false
 },
 {
  "type": "event",
  "name": "TaskSource",
  "inputs": [
   {
    "name": "taskId",
    "type": "uint256",
    "indexed": true,
    "internalType": "uint256"
   },
   {
    "name": "script",
    "type": "bytes",
    "indexed": false,
    "internalType": "bytes"
   },
   {
    "name": "input",
    "type": "bytes",
    "indexed": false,
    "internalType": "bytes"
   }
  ],
  "anonymous": false
 },
 {
  "type": "event",
  "name": "Withdrawn",
  "inputs": [
   {
    "name": "account",
    "type": "address",
    "indexed": true,
    "internalType": "address"
   },
   {
    "name": "amount",
    "type": "uint256",
    "indexed": false,
    "internalType": "uint256"
   }
  ],
  "anonymous": false
 },
 {
  "type": "error",
  "name": "AlreadyContested",
  "inputs": []
 },
 {
  "type": "error",
  "name": "BadBatch",
  "inputs": []
 },
 {
  "type": "error",
  "name": "DeadlineNotPassed",
  "inputs": []
 },
 {
  "type": "error",
  "name": "NotDeveloper",
  "inputs": []
 },
 {
  "type": "error",
  "name": "NotOpen",
  "inputs": []
 },
 {
  "type": "error",
  "name": "NoteTooLong",
  "inputs": []
 },
 {
  "type": "error",
  "name": "NothingOwed",
  "inputs": []
 },
 {
  "type": "error",
  "name": "OpenRefused",
  "inputs": [
   {
    "name": "reasons",
    "type": "uint256",
    "internalType": "uint256"
   }
  ]
 },
 {
  "type": "error",
  "name": "ReceiptRefused",
  "inputs": [
   {
    "name": "index",
    "type": "uint256",
    "internalType": "uint256"
   },
   {
    "name": "reasons",
    "type": "uint256",
    "internalType": "uint256"
   }
  ]
 },
 {
  "type": "error",
  "name": "Reentrancy",
  "inputs": []
 },
 {
  "type": "error",
  "name": "TransferFailed",
  "inputs": []
 },
 {
  "type": "error",
  "name": "UnknownAttempt",
  "inputs": []
 }
] as const;
