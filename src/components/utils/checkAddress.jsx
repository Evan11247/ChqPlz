/**
 * Address Status Checker Utility
 * Determines the status of an address based on active lookup records
 */

/**
 * Get the status of an address based on lookup records
 * @param {Array} allMatches - All matching AddressLookup records
 * @returns {Object} - { status, statusColor, detail, matchCount, redCount, yellowCount }
 */
export default function getAddressStatus(allMatches) {
  // Filter to only active (non-deleted) records
  const activeMatches = allMatches.filter(record => !record.deletedAt);
  
  // Check for YELLOW (late payment) records and RED (unresolved) records
  const yellowRecords = activeMatches.filter(r => r.status === 'yellow');
  const redRecords = activeMatches.filter(r => !r.status || r.status === 'red');
  
  let status, statusColor, detail, matchCount;
  
  if (redRecords.length > 0) {
    // RED: Active unpaid/unresolved flags exist
    status = 'RED';
    statusColor = 'RED';
    matchCount = redRecords.length;
    detail = `This address has ${matchCount} unresolved issue${matchCount > 1 ? 's' : ''}.`;
  } else if (yellowRecords.length > 0) {
    // YELLOW: Late payment history (active records with status=yellow)
    status = 'YELLOW';
    statusColor = 'YELLOW';
    matchCount = yellowRecords.length;
    detail = 'Late payment history on file (settled).';
  } else {
    // GREEN: No flags and no late payment history
    status = 'OK';
    statusColor = 'GREEN';
    matchCount = 0;
    detail = 'No issues found for this address.';
  }
  
  return {
    status,
    statusColor,
    detail,
    matchCount,
    redCount: redRecords.length,
    yellowCount: yellowRecords.length
  };
}