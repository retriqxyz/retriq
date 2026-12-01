// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title RetriqBudgetMath
/// @notice Pure budget arithmetic shared by RetriqReceiptBook and its tests. The site and the runner use the same rules
///         (src/lib/run/budget.ts) so an attempt is stopped at exactly the point the contract will accept.
library RetriqBudgetMath {
    /// @notice Compute units still unspent in a task budget.
    function remaining(uint64 budgetUnits, uint64 unitsUsed) internal pure returns (uint64) {
        return unitsUsed >= budgetUnits ? 0 : budgetUnits - unitsUsed;
    }

    /// @notice Most compute units the next attempt may use: the per-attempt cap or what is left, whichever is lower.
    function allowance(uint64 budgetUnits, uint64 unitsUsed, uint64 maxUnitsPerAttempt) internal pure returns (uint64) {
        uint64 left = remaining(budgetUnits, unitsUsed);
        return left < maxUnitsPerAttempt ? left : maxUnitsPerAttempt;
    }

    /// @notice Price of `units` at `pricePerUnit` wei. Both are bounded (uint64 x uint128), so the product fits in 192 bits.
    function cost(uint64 units, uint128 pricePerUnit) internal pure returns (uint256) {
        return uint256(units) * uint256(pricePerUnit);
    }

    /// @notice The HYPE a task must lock when it opens: the whole budget at the task's price.
    function escrowFor(uint64 budgetUnits, uint128 pricePerUnit) internal pure returns (uint256) {
        return uint256(budgetUnits) * uint256(pricePerUnit);
    }
}
