// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {RetriqBudgetMath as M} from "./RetriqBudgetMath.sol";

/// @title RetriqReceiptBook
/// @notice One compute budget per task, one signed receipt per attempt. A developer opens a task for a script (its source
///         is published in the TaskSource event, so anyone can run it again), names the runner that may report attempts,
///         and sets a budget in compute units. Each attempt the runner reports is an EIP-712 receipt signed by that runner:
///         task, attempt number, script and input hashes, compute units, cost, status and output hash. The book checks the
///         signature, the attempt order and the budget, keeps every attempt (failed ones too), and marks the attempt that
///         produced the final output.
/// @dev Powers, all enforced here and not only in the site:
///      - Developer (the wallet that opened the task): may close it early (receipts are still accepted for CLOSE_GRACE so a
///        runner is not robbed of work it already did), may flag an attempt as contested (a public note, it moves no funds),
///        and is refunded whatever part of the escrow was not spent.
///      - Runner (named at open, cannot be changed): its signature is the only way to record an attempt. It can never record
///        more than the budget, more than maxUnitsPerAttempt in one attempt, a cost other than units x price, an attempt out
///        of order, or the same attempt twice. It is paid units x price per recorded attempt from the task's escrow.
///      - Anyone: may relay signed receipts (the signature is what counts, not the sender), settle a task whose deadline
///        has passed, and read everything.
///      - Nobody: there is no owner, admin, pause, fee or upgrade. The contract holds HYPE only as task escrow and as
///        balances owed to runners and developers; each address withdraws its own balance (pull payments).
///      - An escrow is optional: a task priced at 0 locks nothing and is a pure record.
contract RetriqReceiptBook {
    // ------------------------------------------------------------------ types

    struct Task {
        address developer;
        uint64 budgetUnits;
        uint32 maxAttempts;
        address runner;
        uint64 unitsUsed;
        uint32 attempts;
        uint64 maxUnitsPerAttempt;
        uint32 finalAttempt; // 0 until an attempt succeeds
        uint8 state;
        uint128 pricePerUnit; // wei of HYPE per compute unit, 0 = no escrow
        uint128 escrow; // HYPE still held for this task
        uint64 deadline;
        uint64 openedAt;
        uint32 meterVersion;
        bytes32 scriptHash;
        bytes32 inputHash;
    }

    /// @notice What the runner signs for one attempt (EIP-712 struct "Receipt").
    struct Receipt {
        uint256 taskId;
        uint32 attempt;
        bytes32 scriptHash;
        bytes32 inputHash;
        uint64 computeUnits;
        uint128 cost;
        uint8 status;
        bytes32 outputHash;
        uint32 durationMs;
        address runner;
    }

    /// @notice What the book keeps for a recorded attempt.
    struct Attempt {
        uint64 computeUnits;
        uint8 status;
        bool contested;
        uint32 durationMs;
        uint64 recordedAt;
        uint128 cost;
        bytes32 outputHash;
        bytes32 digest;
    }

    // ------------------------------------------------------------------ constants

    uint8 public constant STATUS_SUCCEEDED = 1;
    uint8 public constant STATUS_FAILED = 2;
    uint8 public constant STATUS_HALTED = 3; // stopped because the attempt reached its allowance

    uint8 public constant STATE_OPEN = 1;
    uint8 public constant STATE_SUCCEEDED = 2;
    uint8 public constant STATE_EXHAUSTED = 3; // budget or attempts used up without a success
    uint8 public constant STATE_CLOSED = 4; // deadline passed (or closed by the developer) before a success

    uint256 public constant MAX_SCRIPT_BYTES = 12_288;
    uint256 public constant MAX_INPUT_BYTES = 4_096;
    uint32 public constant MAX_ATTEMPTS = 16;
    uint64 public constant MAX_BUDGET_UNITS = 10_000_000;
    uint128 public constant MAX_PRICE_PER_UNIT = 1e24;
    uint64 public constant MAX_TASK_DURATION = 30 days;
    uint64 public constant MIN_TASK_DURATION = 10 minutes;
    uint64 public constant CLOSE_GRACE = 15 minutes;
    uint256 public constant MAX_BATCH = 16;

    bytes32 public constant RECEIPT_TYPEHASH = keccak256(
        "Receipt(uint256 taskId,uint32 attempt,bytes32 scriptHash,bytes32 inputHash,uint64 computeUnits,uint128 cost,uint8 status,bytes32 outputHash,uint32 durationMs,address runner)"
    );
    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant NAME_HASH = keccak256("RetriqReceiptBook");
    bytes32 private constant VERSION_HASH = keccak256("1");
    /// @dev secp256k1n / 2: signatures with a larger s are refused (no malleable twins).
    uint256 private constant HALF_N = 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;

    // ------------------------------------------------------------------ reasons (bit positions)

    // openTask
    uint256 internal constant O_BAD_RUNNER = 1 << 0;
    uint256 internal constant O_SCRIPT_SIZE = 1 << 1;
    uint256 internal constant O_INPUT_SIZE = 1 << 2;
    uint256 internal constant O_BAD_BUDGET = 1 << 3;
    uint256 internal constant O_BAD_PER_ATTEMPT = 1 << 4;
    uint256 internal constant O_BAD_ATTEMPTS = 1 << 5;
    uint256 internal constant O_BAD_DEADLINE = 1 << 6;
    uint256 internal constant O_BAD_PRICE = 1 << 7;
    uint256 internal constant O_WRONG_VALUE = 1 << 8;

    // receipts
    uint256 internal constant R_UNKNOWN_TASK = 1 << 0;
    uint256 internal constant R_NOT_OPEN = 1 << 1;
    uint256 internal constant R_PAST_DEADLINE = 1 << 2;
    uint256 internal constant R_WRONG_TASK = 1 << 3;
    uint256 internal constant R_WRONG_ATTEMPT = 1 << 4;
    uint256 internal constant R_WRONG_SCRIPT = 1 << 5;
    uint256 internal constant R_WRONG_INPUT = 1 << 6;
    uint256 internal constant R_WRONG_RUNNER = 1 << 7;
    uint256 internal constant R_OVER_ALLOWANCE = 1 << 8;
    uint256 internal constant R_ZERO_UNITS = 1 << 9;
    uint256 internal constant R_BAD_COST = 1 << 10;
    uint256 internal constant R_BAD_STATUS = 1 << 11;
    uint256 internal constant R_HALTED_EARLY = 1 << 12;
    uint256 internal constant R_BAD_SIGNATURE = 1 << 13;

    // ------------------------------------------------------------------ storage

    uint256 public taskCount;
    mapping(uint256 => Task) private tasks;
    mapping(uint256 => mapping(uint32 => Attempt)) private attemptsOf;
    /// @notice HYPE each address may withdraw: runner pay and developer refunds.
    mapping(address => uint256) public owed;
    /// @notice Sum of all `owed` balances (kept for the solvency check: balance == open escrow + totalOwed).
    uint256 public totalOwed;
    /// @notice Sum of the escrow of all tasks.
    uint256 public totalEscrow;

    uint256 private locked = 1;

    // ------------------------------------------------------------------ events

    event TaskOpened(
        uint256 indexed taskId,
        address indexed developer,
        address indexed runner,
        bytes32 scriptHash,
        bytes32 inputHash,
        uint64 budgetUnits,
        uint64 maxUnitsPerAttempt,
        uint32 maxAttempts,
        uint128 pricePerUnit,
        uint64 deadline,
        uint32 meterVersion
    );
    /// @notice The script and input themselves, so anyone can run the task again and compare.
    event TaskSource(uint256 indexed taskId, bytes script, bytes input);
    event ReceiptRecorded(
        uint256 indexed taskId,
        uint32 indexed attempt,
        uint8 status,
        uint64 computeUnits,
        uint128 cost,
        bytes32 outputHash,
        uint32 durationMs,
        bytes32 digest
    );
    event TaskFinished(uint256 indexed taskId, uint8 state, uint32 finalAttempt, uint64 unitsUsed, uint128 refunded);
    event CloseRequested(uint256 indexed taskId, uint64 deadline);
    event AttemptContested(uint256 indexed taskId, uint32 indexed attempt, bytes32 noteHash, string note);
    event Withdrawn(address indexed account, uint256 amount);

    // ------------------------------------------------------------------ errors

    error OpenRefused(uint256 reasons);
    error ReceiptRefused(uint256 index, uint256 reasons);
    error BadBatch();
    error NotDeveloper();
    error NotOpen();
    error DeadlineNotPassed();
    error UnknownAttempt();
    error AlreadyContested();
    error NoteTooLong();
    error NothingOwed();
    error TransferFailed();
    error Reentrancy();

    modifier nonReentrant() {
        if (locked != 1) revert Reentrancy();
        locked = 2;
        _;
        locked = 1;
    }

    // ------------------------------------------------------------------ EIP-712

    /// @notice The EIP-712 domain separator for this chain and this contract (computed on every call: no immutables, so
    ///         the deployed runtime equals this build byte for byte).
    function DOMAIN_SEPARATOR() public view returns (bytes32) {
        return keccak256(abi.encode(DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, block.chainid, address(this)));
    }

    /// @notice EIP-5267 domain description, so wallets and tools can rebuild the domain.
    function eip712Domain()
        external
        view
        returns (bytes1 fields, string memory name, string memory version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] memory extensions)
    {
        return (hex"0f", "RetriqReceiptBook", "1", block.chainid, address(this), bytes32(0), new uint256[](0));
    }

    /// @notice The digest a runner signs for `r` (EIP-712 typed data hash).
    function receiptDigest(Receipt calldata r) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                RECEIPT_TYPEHASH,
                r.taskId,
                r.attempt,
                r.scriptHash,
                r.inputHash,
                r.computeUnits,
                r.cost,
                r.status,
                r.outputHash,
                r.durationMs,
                r.runner
            )
        );
        return keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR(), structHash));
    }

    /// @dev Recovers the signer of a 65-byte (r, s, v) signature; address(0) when malformed or malleable.
    function _recover(bytes32 digest, bytes calldata sig) private pure returns (address) {
        if (sig.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(sig.offset)
            s := calldataload(add(sig.offset, 32))
            v := byte(0, calldataload(add(sig.offset, 64)))
        }
        if (v < 27) v += 27;
        if ((v != 27 && v != 28) || uint256(s) > HALF_N) return address(0);
        return ecrecover(digest, v, r, s);
    }

    // ------------------------------------------------------------------ open

    /// @notice Reasons openTask would refuse these parameters (0 = it would accept).
    function checkOpen(
        uint256 scriptLength,
        uint256 inputLength,
        address runner,
        uint64 budgetUnits,
        uint64 maxUnitsPerAttempt,
        uint32 maxAttempts,
        uint128 pricePerUnit,
        uint64 deadline,
        uint256 value
    ) public view returns (uint256 reasons) {
        if (runner == address(0)) reasons |= O_BAD_RUNNER;
        if (scriptLength == 0 || scriptLength > MAX_SCRIPT_BYTES) reasons |= O_SCRIPT_SIZE;
        if (inputLength > MAX_INPUT_BYTES) reasons |= O_INPUT_SIZE;
        if (budgetUnits == 0 || budgetUnits > MAX_BUDGET_UNITS) reasons |= O_BAD_BUDGET;
        if (maxUnitsPerAttempt == 0 || maxUnitsPerAttempt > budgetUnits) reasons |= O_BAD_PER_ATTEMPT;
        if (maxAttempts == 0 || maxAttempts > MAX_ATTEMPTS) reasons |= O_BAD_ATTEMPTS;
        if (deadline < block.timestamp + MIN_TASK_DURATION || deadline > block.timestamp + MAX_TASK_DURATION) reasons |= O_BAD_DEADLINE;
        if (pricePerUnit > MAX_PRICE_PER_UNIT) reasons |= O_BAD_PRICE;
        else if (value != M.escrowFor(budgetUnits, pricePerUnit)) reasons |= O_WRONG_VALUE;
    }

    /// @notice Opens a task. `msg.value` must equal budgetUnits x pricePerUnit (0 when the task is priced at 0).
    /// @param script The script source (UTF-8), published in TaskSource; only its hash is stored.
    /// @param input The input the script receives on every attempt, published the same way.
    /// @param runner The only address whose signed receipts this task accepts. An EOA (no contract signatures).
    /// @param meterVersion Version of the metering rules the receipts follow (the site documents version 1).
    function openTask(
        bytes calldata script,
        bytes calldata input,
        address runner,
        uint64 budgetUnits,
        uint64 maxUnitsPerAttempt,
        uint32 maxAttempts,
        uint128 pricePerUnit,
        uint64 deadline,
        uint32 meterVersion
    ) external payable nonReentrant returns (uint256 taskId) {
        uint256 reasons = checkOpen(script.length, input.length, runner, budgetUnits, maxUnitsPerAttempt, maxAttempts, pricePerUnit, deadline, msg.value);
        if (reasons != 0) revert OpenRefused(reasons);

        taskId = ++taskCount;
        Task storage t = tasks[taskId];
        t.developer = msg.sender;
        t.runner = runner;
        t.budgetUnits = budgetUnits;
        t.maxUnitsPerAttempt = maxUnitsPerAttempt;
        t.maxAttempts = maxAttempts;
        t.pricePerUnit = pricePerUnit;
        t.escrow = uint128(msg.value);
        t.deadline = deadline;
        t.openedAt = uint64(block.timestamp);
        t.meterVersion = meterVersion;
        t.scriptHash = keccak256(script);
        t.inputHash = keccak256(input);
        t.state = STATE_OPEN;
        totalEscrow += msg.value;

        emit TaskOpened(taskId, msg.sender, runner, t.scriptHash, t.inputHash, budgetUnits, maxUnitsPerAttempt, maxAttempts, pricePerUnit, deadline, meterVersion);
        emit TaskSource(taskId, script, input);
    }

    // ------------------------------------------------------------------ receipts

    /// @notice Reasons the book would refuse `r` as the next attempt of `taskId` (0 = it would accept). The site shows these
    ///         before anything is sent; a refused transaction leaves no log.
    function checkReceipt(uint256 taskId, Receipt calldata r, bytes calldata sig) public view returns (uint256 reasons) {
        Task storage t = tasks[taskId];
        if (t.state == 0) return R_UNKNOWN_TASK;
        return _check(t, taskId, r, sig, t.attempts + 1, t.unitsUsed);
    }

    function _check(Task storage t, uint256 taskId, Receipt calldata r, bytes calldata sig, uint32 expectedAttempt, uint64 unitsUsed)
        private
        view
        returns (uint256 reasons)
    {
        if (t.state != STATE_OPEN) reasons |= R_NOT_OPEN;
        if (block.timestamp > t.deadline) reasons |= R_PAST_DEADLINE;
        if (r.taskId != taskId) reasons |= R_WRONG_TASK;
        if (r.attempt != expectedAttempt || r.attempt > t.maxAttempts) reasons |= R_WRONG_ATTEMPT;
        if (r.scriptHash != t.scriptHash) reasons |= R_WRONG_SCRIPT;
        if (r.inputHash != t.inputHash) reasons |= R_WRONG_INPUT;
        if (r.runner != t.runner) reasons |= R_WRONG_RUNNER;
        uint64 allowed = M.allowance(t.budgetUnits, unitsUsed, t.maxUnitsPerAttempt);
        if (r.computeUnits == 0) reasons |= R_ZERO_UNITS;
        if (r.computeUnits > allowed) reasons |= R_OVER_ALLOWANCE;
        if (uint256(r.cost) != M.cost(r.computeUnits, t.pricePerUnit)) reasons |= R_BAD_COST;
        if (r.status < STATUS_SUCCEEDED || r.status > STATUS_HALTED) reasons |= R_BAD_STATUS;
        // An attempt may only claim it was halted by the budget when it really used the whole allowance.
        if (r.status == STATUS_HALTED && r.computeUnits != allowed) reasons |= R_HALTED_EARLY;
        if (_recover(receiptDigest(r), sig) != t.runner || t.runner == address(0)) reasons |= R_BAD_SIGNATURE;
    }

    /// @notice Records signed receipts for consecutive attempts of one task, in order. Anyone may send them; each must be
    ///         signed by the task's runner. Stops the task when an attempt succeeds, or when the budget or the attempts
    ///         are used up; the unspent escrow then becomes the developer's to withdraw.
    function submitReceipts(uint256 taskId, Receipt[] calldata rs, bytes[] calldata sigs) external nonReentrant {
        if (rs.length == 0 || rs.length > MAX_BATCH || rs.length != sigs.length) revert BadBatch();
        Task storage t = tasks[taskId];
        if (t.state == 0) revert ReceiptRefused(0, R_UNKNOWN_TASK);
        for (uint256 i = 0; i < rs.length; i++) {
            Receipt calldata r = rs[i];
            uint256 reasons = _check(t, taskId, r, sigs[i], t.attempts + 1, t.unitsUsed);
            if (reasons != 0) revert ReceiptRefused(i, reasons);

            bytes32 digest = receiptDigest(r);
            t.attempts = r.attempt;
            t.unitsUsed += r.computeUnits;
            attemptsOf[taskId][r.attempt] = Attempt({
                computeUnits: r.computeUnits,
                status: r.status,
                contested: false,
                durationMs: r.durationMs,
                recordedAt: uint64(block.timestamp),
                cost: r.cost,
                outputHash: r.outputHash,
                digest: digest
            });
            if (r.cost != 0) {
                t.escrow -= r.cost; // r.cost <= allowance x price <= escrow left, so this cannot underflow
                totalEscrow -= r.cost;
                owed[t.runner] += r.cost;
                totalOwed += r.cost;
            }
            emit ReceiptRecorded(taskId, r.attempt, r.status, r.computeUnits, r.cost, r.outputHash, r.durationMs, digest);

            if (r.status == STATUS_SUCCEEDED) {
                t.finalAttempt = r.attempt;
                _finish(t, taskId, STATE_SUCCEEDED);
            } else if (t.attempts == t.maxAttempts || t.unitsUsed >= t.budgetUnits) {
                _finish(t, taskId, STATE_EXHAUSTED);
            }
        }
    }

    function _finish(Task storage t, uint256 taskId, uint8 state) private {
        t.state = state;
        uint128 refund = t.escrow;
        if (refund != 0) {
            t.escrow = 0;
            totalEscrow -= refund;
            owed[t.developer] += refund;
            totalOwed += refund;
        }
        emit TaskFinished(taskId, state, t.finalAttempt, t.unitsUsed, refund);
    }

    // ------------------------------------------------------------------ developer + anyone

    /// @notice Developer only: stop accepting receipts after CLOSE_GRACE from now (or the deadline, if sooner). The grace
    ///         lets the runner record attempts it has already run.
    function close(uint256 taskId) external {
        Task storage t = tasks[taskId];
        if (t.developer != msg.sender) revert NotDeveloper();
        if (t.state != STATE_OPEN) revert NotOpen();
        uint64 soon = uint64(block.timestamp) + CLOSE_GRACE;
        if (soon < t.deadline) t.deadline = soon;
        emit CloseRequested(taskId, t.deadline);
    }

    /// @notice Anyone: ends an open task whose deadline has passed and frees its unspent escrow for the developer.
    function settle(uint256 taskId) external nonReentrant {
        Task storage t = tasks[taskId];
        if (t.state != STATE_OPEN) revert NotOpen();
        if (block.timestamp <= t.deadline) revert DeadlineNotPassed();
        _finish(t, taskId, STATE_CLOSED);
    }

    /// @notice Developer only: a public note that an attempt's receipt is disputed (for example, running the published
    ///         script again gave other compute units or another output). It moves no funds and cannot be undone.
    function contest(uint256 taskId, uint32 attempt, string calldata note) external {
        Task storage t = tasks[taskId];
        if (t.developer != msg.sender) revert NotDeveloper();
        Attempt storage a = attemptsOf[taskId][attempt];
        if (a.status == 0) revert UnknownAttempt();
        if (a.contested) revert AlreadyContested();
        if (bytes(note).length > 280) revert NoteTooLong();
        a.contested = true;
        emit AttemptContested(taskId, attempt, keccak256(bytes(note)), note);
    }

    /// @notice Sends the caller everything it is owed (runner pay and refunds), in HYPE.
    function withdraw() external nonReentrant {
        uint256 amount = owed[msg.sender];
        if (amount == 0) revert NothingOwed();
        owed[msg.sender] = 0;
        totalOwed -= amount;
        emit Withdrawn(msg.sender, amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ------------------------------------------------------------------ views

    function getTask(uint256 taskId) external view returns (Task memory) {
        return tasks[taskId];
    }

    function getAttempt(uint256 taskId, uint32 attempt) external view returns (Attempt memory) {
        return attemptsOf[taskId][attempt];
    }

    /// @notice Every recorded attempt of a task, in order.
    function getAttempts(uint256 taskId) external view returns (Attempt[] memory out) {
        uint32 n = tasks[taskId].attempts;
        out = new Attempt[](n);
        for (uint32 i = 0; i < n; i++) out[i] = attemptsOf[taskId][i + 1];
    }

    /// @notice Compute units the task still has.
    function remainingUnits(uint256 taskId) external view returns (uint64) {
        Task storage t = tasks[taskId];
        return M.remaining(t.budgetUnits, t.unitsUsed);
    }

    /// @notice Most compute units the next attempt may report.
    function nextAllowance(uint256 taskId) external view returns (uint64) {
        Task storage t = tasks[taskId];
        if (t.state != STATE_OPEN) return 0;
        return M.allowance(t.budgetUnits, t.unitsUsed, t.maxUnitsPerAttempt);
    }
}
