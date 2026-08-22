/**
 * Unit tests for DatatableController.
 * Bulk threshold: 251 records inserted via TestDataFactory so that
 * every test crosses the 200-record trigger batch boundary.
 */
@IsTest
private class DatatableControllerTest {

    private static final Integer BULK_COUNT = 251;
    private static final Integer PAGE_SIZE  = 10;

    @TestSetup
    static void setupTestData() {
        TestDataFactory.createAccounts(BULK_COUNT, true);
    }

    // =========================================================================
    // getRecords — happy-path paging
    // =========================================================================

    @IsTest
    static void getRecords_DefaultPaging_ReturnsPagedResult() {
        // Given — 251 accounts in org from @TestSetup

        // When
        Test.startTest();
        DatatableController.PagedResult result =
            DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'asc', null);
        Test.stopTest();

        // Then
        Assert.isNotNull(result, 'Result should not be null');
        Assert.areEqual(BULK_COUNT, result.totalCount,
            'Total count should equal the number of inserted accounts');
        Assert.areEqual(PAGE_SIZE, result.records.size(),
            'Page 1 should return exactly pageSize records');
        Assert.areEqual(PAGE_SIZE,  result.pageSize,   'pageSize should be echoed back');
        Assert.areEqual(1,          result.pageNumber, 'pageNumber should be echoed back');
    }

    @IsTest
    static void getRecords_SecondPage_ReturnsCorrectOffset() {
        // Given
        Integer page = 2;

        // When
        Test.startTest();
        DatatableController.PagedResult page1 =
            DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'asc', null);
        DatatableController.PagedResult page2 =
            DatatableController.getRecords(PAGE_SIZE, page, 'Name', 'asc', null);
        Test.stopTest();

        // Then
        Assert.areEqual(PAGE_SIZE, page2.records.size(),
            'Page 2 should also return pageSize records');
        // Pages must not overlap — first record of page 2 != last record of page 1
        Id lastOnPage1  = page1.records[page1.records.size() - 1].Id;
        Id firstOnPage2 = page2.records[0].Id;
        Assert.areNotEqual(lastOnPage1, firstOnPage2,
            'Page 1 and page 2 should not share records');
    }

    // =========================================================================
    // getRecords — sorting
    // =========================================================================

    @IsTest
    static void getRecords_SortByName_Ascending_ReturnsOrderedRecords() {
        // When
        Test.startTest();
        DatatableController.PagedResult result =
            DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'asc', null);
        Test.stopTest();

        // Then — first record name should be <= second in lexicographic order
        Assert.isTrue(
            result.records[0].Name <= result.records[1].Name,
            'Records should be sorted ascending by Name'
        );
    }

    @IsTest
    static void getRecords_SortByName_Descending_ReturnsOrderedRecords() {
        // When
        Test.startTest();
        DatatableController.PagedResult result =
            DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'desc', null);
        Test.stopTest();

        // Then
        Assert.isTrue(
            result.records[0].Name >= result.records[1].Name,
            'Records should be sorted descending by Name'
        );
    }

    @IsTest
    static void getRecords_InvalidSortField_DefaultsToName() {
        // When — pass a field name not in the allowlist
        Test.startTest();
        DatatableController.PagedResult result =
            DatatableController.getRecords(PAGE_SIZE, 1, 'BillingStreet__malicious; DROP TABLE', 'asc', null);
        Test.stopTest();

        // Then — should still return results without throwing, falling back to Name sort
        Assert.isNotNull(result, 'Should not throw on an invalid sort field');
        Assert.isFalse(result.records.isEmpty(), 'Should return records even with invalid sortBy');
    }

    // =========================================================================
    // getRecords — search filter
    // =========================================================================

    @IsTest
    static void getRecords_SearchTerm_FiltersResults() {
        // Given — insert a uniquely named account
        Account target = new Account(Name = 'ZZZ_UniqueSearchTarget');
        insert target;

        // When
        Test.startTest();
        DatatableController.PagedResult matchResult =
            DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'asc', 'ZZZ_Unique');
        DatatableController.PagedResult noMatchResult =
            DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'asc', 'XYZZY_NORESULT_99999');
        Test.stopTest();

        // Then
        Assert.areEqual(1, matchResult.totalCount,
            'Only the uniquely named account should match');
        Assert.areEqual('ZZZ_UniqueSearchTarget', matchResult.records[0].Name,
            'Matched record should be the unique account');
        Assert.areEqual(0, noMatchResult.totalCount,
            'Non-matching search should return zero records');
    }

    @IsTest
    static void getRecords_BlankSearchTerm_ReturnsAllRecords() {
        // When
        Test.startTest();
        DatatableController.PagedResult result =
            DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'asc', '   ');
        Test.stopTest();

        // Then — blank/whitespace search = no filter
        Assert.areEqual(BULK_COUNT, result.totalCount,
            'Blank search term should return all records');
    }

    // =========================================================================
    // getRecords — edge cases
    // =========================================================================

    @IsTest
    static void getRecords_NullParams_UsesDefaults() {
        // When
        Test.startTest();
        DatatableController.PagedResult result =
            DatatableController.getRecords(null, null, null, null, null);
        Test.stopTest();

        // Then
        Assert.isNotNull(result, 'Null params should not throw');
        Assert.areEqual(10, result.pageSize,   'Default page size should be 10');
        Assert.areEqual(1,  result.pageNumber, 'Default page number should be 1');
    }

    @IsTest
    static void getRecords_OversizedPageSize_CapsAt200() {
        // When
        Test.startTest();
        DatatableController.PagedResult result =
            DatatableController.getRecords(999, 1, 'Name', 'asc', null);
        Test.stopTest();

        // Then
        Assert.areEqual(200, result.pageSize, 'Page size should be capped at 200');
        Assert.areEqual(200, result.records.size(),
            'Records returned should be capped at 200 even when more exist');
    }

    // =========================================================================
    // updateRecords
    // =========================================================================

    @IsTest
    static void updateRecords_ValidList_UpdatesSuccessfully() {
        // Given
        List<Account> accounts = [SELECT Id, Industry FROM Account LIMIT 5];
        for (Account a : accounts) {
            a.Industry = 'Healthcare';
        }

        // When
        Test.startTest();
        DatatableController.updateRecords(accounts);
        Test.stopTest();

        // Then
        List<Account> updated = [SELECT Id, Industry FROM Account WHERE Id IN :accounts];
        for (Account a : updated) {
            Assert.areEqual('Healthcare', a.Industry,
                'Industry should be updated to Healthcare');
        }
    }

    @IsTest
    static void updateRecords_EmptyList_NoOpNoException() {
        // When / Then — must not throw
        Test.startTest();
        try {
            DatatableController.updateRecords(new List<Account>());
        } catch (Exception e) {
            Assert.fail('updateRecords with empty list should not throw: ' + e.getMessage());
        }
        Test.stopTest();
    }

    @IsTest
    static void updateRecords_NullList_NoOpNoException() {
        // When / Then
        Test.startTest();
        try {
            DatatableController.updateRecords(null);
        } catch (Exception e) {
            Assert.fail('updateRecords with null should not throw: ' + e.getMessage());
        }
        Test.stopTest();
    }

    // =========================================================================
    // deleteRecords
    // =========================================================================

    @IsTest
    static void deleteRecords_ValidIds_DeletesRecords() {
        // Given
        List<Account> toDelete = [SELECT Id FROM Account LIMIT 3];
        List<Id> ids = new List<Id>{ toDelete[0].Id, toDelete[1].Id, toDelete[2].Id };

        // When
        Test.startTest();
        DatatableController.deleteRecords(ids);
        Test.stopTest();

        // Then
        Integer remaining = [SELECT COUNT() FROM Account WHERE Id IN :ids];
        Assert.areEqual(0, remaining, 'All specified records should be deleted');
    }

    @IsTest
    static void deleteRecords_EmptyList_ThrowsAuraHandledException() {
        // When / Then
        Test.startTest();
        try {
            DatatableController.deleteRecords(new List<Id>());
            Assert.fail('Expected AuraHandledException for empty list');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().containsIgnoreCase('No records specified'),
                'Exception message should indicate no records: ' + e.getMessage()
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void deleteRecords_NullList_ThrowsAuraHandledException() {
        // When / Then
        Test.startTest();
        try {
            DatatableController.deleteRecords(null);
            Assert.fail('Expected AuraHandledException for null list');
        } catch (AuraHandledException e) {
            Assert.isNotNull(e.getMessage(), 'Exception should have a message');
        }
        Test.stopTest();
    }

    @IsTest
    static void deleteRecords_NonExistentId_ThrowsAuraHandledException() {
        // Given — fabricate an Id that cannot exist
        Id fakeId = '001000000000000AAA';

        // When / Then
        Test.startTest();
        try {
            DatatableController.deleteRecords(new List<Id>{ fakeId });
            Assert.fail('Expected AuraHandledException for non-existent Id');
        } catch (AuraHandledException e) {
            Assert.isNotNull(e.getMessage(),
                'Should throw when record is not found');
        }
        Test.stopTest();
    }

    // =========================================================================
    // Security — System.runAs with Standard User
    // =========================================================================

    @IsTest
    static void getRecords_StandardUser_RespectsUserMode() {
        // Given
        User stdUser = TestDataFactory.createStandardUser(true);

        // When
        Test.startTest();
        DatatableController.PagedResult result;
        System.runAs(stdUser) {
            result = DatatableController.getRecords(PAGE_SIZE, 1, 'Name', 'asc', null);
        }
        Test.stopTest();

        // Then — standard user can read Accounts by default
        Assert.isNotNull(result, 'Standard user should be able to call getRecords');
        Assert.isFalse(result.records.isEmpty(), 'Standard user should see accounts');
    }
}
