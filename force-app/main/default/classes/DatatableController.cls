/**
 * @AuraEnabled controller backing the reusableDatatable LWC.
 * Provides server-side paginated, sorted, and filtered Account queries,
 * plus bulk update and delete operations with full FLS/CRUD enforcement
 * via USER_MODE (required at API 67.0+).
 */
public with sharing class DatatableController {

    // Allowed sort fields — validated before dynamic SOQL interpolation
    private static final Set<String> ALLOWED_SORT_FIELDS = new Set<String>{
        'Name', 'Industry', 'AnnualRevenue', 'Phone', 'CreatedDate', 'LastModifiedDate'
    };

    private static final Integer DEFAULT_PAGE_SIZE = 10;
    private static final Integer MAX_PAGE_SIZE     = 200;
    // SOQL OFFSET ceiling — warn callers above this threshold
    private static final Integer MAX_OFFSET        = 2000;

    // =========================================================================
    // READ — cacheable (safe for @wire)
    // =========================================================================

    /**
     * Returns a page of Account records with total count for pagination.
     * Dynamic ORDER BY is safe: sortBy is validated against ALLOWED_SORT_FIELDS,
     * sortDirection is constrained to 'ASC'/'DESC', and searchTerm uses a bind var.
     *
     * @param pageSize      Records per page (1–200, defaults to 10)
     * @param pageNumber    1-based page index (defaults to 1)
     * @param sortBy        Field API name to sort by (defaults to 'Name')
     * @param sortDirection 'asc' or 'desc' (defaults to 'asc')
     * @param searchTerm    Optional name filter (LIKE match, blank = all)
     * @return              PagedResult wrapper with records, totalCount, pageSize, pageNumber
     */
    @AuraEnabled(cacheable=true)
    public static PagedResult getRecords(
        Integer pageSize,
        Integer pageNumber,
        String  sortBy,
        String  sortDirection,
        String  searchTerm
    ) {
        try {
            Integer resolvedPageSize   = resolvePageSize(pageSize);
            Integer resolvedPageNumber = (pageNumber != null && pageNumber > 0) ? pageNumber : 1;
            String  resolvedSortField  = resolveSortField(sortBy);
            String  resolvedSortDir    = ('desc'.equalsIgnoreCase(sortDirection)) ? 'DESC' : 'ASC';

            Integer offsetValue = (resolvedPageNumber - 1) * resolvedPageSize;

            // Bind variable for search — no injection risk
            String searchKey = String.isBlank(searchTerm)
                ? '%'
                : '%' + searchTerm.trim() + '%';

            // Dynamic only for ORDER BY; all other user input uses bind variables
            String query =
                'SELECT Id, Name, Industry, AnnualRevenue, Phone, CreatedDate, LastModifiedDate ' +
                'FROM Account ' +
                'WHERE Name LIKE :searchKey ' +
                'WITH USER_MODE ' +
                'ORDER BY ' + resolvedSortField + ' ' + resolvedSortDir + ' NULLS LAST ' +
                'LIMIT :resolvedPageSize OFFSET :offsetValue';

            List<Account> records = Database.query(query);

            Integer totalCount = [
                SELECT COUNT()
                FROM Account
                WHERE Name LIKE :searchKey
                WITH USER_MODE
            ];

            PagedResult result    = new PagedResult();
            result.records        = records;
            result.totalCount     = totalCount;
            result.pageSize       = resolvedPageSize;
            result.pageNumber     = resolvedPageNumber;
            return result;

        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }

    // =========================================================================
    // WRITE — non-cacheable (DML paths)
    // =========================================================================

    /**
     * Bulk-saves Account records from inline-edit draft values.
     * Uses Security.stripInaccessible + Database.update with USER_MODE for FLS.
     *
     * @param records List of Account records with Id and changed fields
     */
    @AuraEnabled
    public static void updateRecords(List<Account> records) {
        if (records == null || records.isEmpty()) {
            return;
        }
        try {
            SObjectAccessDecision decision = Security.stripInaccessible(
                AccessType.UPDATABLE,
                records
            );
            Database.update(decision.getRecords(), AccessLevel.USER_MODE);
        } catch (DmlException e) {
            throw new AuraHandledException(e.getDmlMessage(0));
        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }

    /**
     * Deletes Account records by Id.
     * Re-queries with USER_MODE so that records the user cannot read are excluded,
     * then validates the full set was found before deleting.
     *
     * @param recordIds List of Account Ids to delete
     */
    @AuraEnabled
    public static void deleteRecords(List<Id> recordIds) {
        if (recordIds == null || recordIds.isEmpty()) {
            throw new AuraHandledException('No records specified for deletion.');
        }
        try {
            List<Account> toDelete = [
                SELECT Id
                FROM Account
                WHERE Id IN :recordIds
                WITH USER_MODE
            ];

            if (toDelete.size() != recordIds.size()) {
                throw new AuraHandledException(
                    'One or more records were not found or you do not have permission to delete them.'
                );
            }

            Database.delete(toDelete, AccessLevel.USER_MODE);
        } catch (DmlException e) {
            throw new AuraHandledException(e.getDmlMessage(0));
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }

    // =========================================================================
    // PRIVATE HELPERS
    // =========================================================================

    private static Integer resolvePageSize(Integer requested) {
        if (requested == null || requested < 1) {
            return DEFAULT_PAGE_SIZE;
        }
        return Math.min(requested, MAX_PAGE_SIZE);
    }

    private static String resolveSortField(String requested) {
        if (String.isBlank(requested) || !ALLOWED_SORT_FIELDS.contains(requested)) {
            return 'Name';
        }
        return requested;
    }

    // =========================================================================
    // WRAPPER CLASSES
    // =========================================================================

    /**
     * Returned by getRecords — carries both the page of data and the total
     * record count so the LWC can compute total pages client-side.
     */
    public class PagedResult {
        @AuraEnabled public List<Account> records;
        @AuraEnabled public Integer       totalCount;
        @AuraEnabled public Integer       pageSize;
        @AuraEnabled public Integer       pageNumber;
    }
}
